import type { Preferences } from "../state/types";
import type { PlayerRuntime, PlayerStatus, QualityOption } from "./runtime";

type SyncedField = keyof Preferences;

interface Reading {
  muted: boolean;
  volume: number;
  quality: string;
}

export interface TwitchSessionOptions {
  host: HTMLElement;
  channel: string;
  parents: string[];
  preferences: Preferences;
  loadTwitch: () => Promise<TwitchEmbed.Namespace>;
  /** Whether the viewer has clicked or typed on the page, inside an embed included. */
  hasInteracted: () => boolean;
  /** Whether the page is in a background tab, where Twitch cannot start a player. */
  isPageHidden: () => boolean;
  onRuntime: (runtime: PlayerRuntime) => void;
  /** The viewer changed something using Twitch's own controls. */
  onPreferences: (preferences: Partial<Preferences>) => void;
}

const POLL_MS = 1000;
/** The embed reports old values for a moment after a command. */
const COMMAND_SETTLE_MS = 1500;
/** Lets "ended" or "offline" arrive before a pause is blamed on the viewer. */
const PAUSE_SETTLE_MS = 800;
/** Twitch can ignore play() in the first quarter of a second after a player comes into view. */
const RESUME_DELAY_MS = 1000;
const OFFLINE_AFTER_PAUSE_MS = 30_000;
const READY_TIMEOUT_MS = 20_000;
const START_TIMEOUT_MS = 8_000;
const QUALITY_TIMEOUT_MS = 3_000;

export const INITIAL_RUNTIME: PlayerRuntime = {
  status: "loading",
  soundBlocked: false,
  qualities: [],
  error: null,
};

/** Leaves out whatever else the caller's object holds, such as the channel. */
function pickSynced({ muted, volume, paused, quality }: Preferences): Preferences {
  return { muted, volume, paused, quality };
}

function roundVolume(volume: number) {
  return Math.round(Math.min(Math.max(volume, 0), 1) * 100) / 100;
}

/**
 * Drives one Twitch embed towards the viewer's preferences.
 *
 * Preferences are what the viewer wants; the runtime is what the embed is doing.
 * They differ often (offline, autoplay blocked, stuck), so an embed's state is
 * only copied back into preferences when the viewer must have caused it.
 */
export class TwitchSession {
  private readonly options: TwitchSessionOptions;
  private wanted: Preferences;
  private runtime = INITIAL_RUNTIME;
  private player: TwitchEmbed.PlayerInstance | null = null;
  private lastReading: Reading | null = null;
  private embedMuted = false;
  private pauseAdoptedAt = 0;
  private commandedAt: Partial<Record<SyncedField, number>> = {};
  private timers = new Set<number>();
  private qualityTimer: number | null = null;
  private pollTimer: number | null = null;
  private destroyed = false;
  /** Bumped per embed, so events from a replaced embed are ignored. */
  private generation = 0;
  private ready = false;
  private offline = false;
  private blocked = false;
  private started = false;
  private stalled = false;
  private restored = false;
  private soundRetried = false;
  private startedWaitingAt = 0;
  private startAttempts = 0;
  private startHeld = false;
  private qualities: QualityOption[] = [];
  private qualitiesExpectedAt = 0;
  private inView = true;
  private cameIntoViewAt = 0;
  private pausedOutOfView = false;

  constructor(options: TwitchSessionOptions) {
    this.options = options;
    this.wanted = pickSynced(options.preferences);
    void this.create();
  }

  /** Applies whatever changed since the last call. Safe to call on every render. */
  setPreferences(preferences: Preferences) {
    const next = pickSynced(preferences);
    const previous = this.wanted;
    this.wanted = next;

    if (!this.ready) {
      return;
    }

    if (next.muted !== previous.muted) {
      this.soundRetried = false;
      this.apply("muted");
    }
    if (next.volume !== previous.volume) this.apply("volume");
    if (next.quality !== previous.quality) this.changeQuality();
    if (next.paused !== previous.paused) {
      this.waitForStart();
      this.apply("paused");
    }

    this.sync();
  }

  /**
   * Twitch pauses a player that is scrolled out of view, and leaves it paused afterwards.
   * Call this when the player goes out of view or comes back.
   */
  setInView(inView: boolean) {
    if (inView && !this.inView) this.cameIntoViewAt = Date.now();
    this.inView = inView;
    this.resumeInView();
  }

  destroy() {
    this.destroyed = true;
    this.teardown();
  }

  private async create() {
    this.teardown();
    const generation = this.generation;
    const isStale = () => this.destroyed || generation !== this.generation;

    this.publish(INITIAL_RUNTIME);

    let twitch: TwitchEmbed.Namespace;

    try {
      twitch = await this.options.loadTwitch();
    } catch (error) {
      if (!isStale()) {
        this.fail(error instanceof Error ? error.message : "Couldn't load Twitch's player.");
      }
      return;
    }

    if (isStale()) {
      return;
    }

    const player = new twitch.Player(this.options.host, {
      channel: this.options.channel,
      width: "100%",
      height: "100%",
      muted: this.wanted.muted,
      autoplay: !this.wanted.paused,
      parent: this.options.parents,
    });
    const on = (event: string, handler: () => void) =>
      player.addEventListener(event, () => {
        if (!isStale()) {
          handler();
          this.sync();
        }
      });

    this.player = player;

    on("ready", () => this.handleReady());
    // Also fires on every normal start, when nothing has to begin again.
    on("online", () => {
      if (this.offline) {
        this.offline = false;
        this.expectNewStart();
      } else {
        this.waitForStart();
      }
    });
    on("offline", () => {
      this.offline = true;
      this.blocked = false;

      // The stream ended and only looked like a pause, so keep it set to play.
      if (this.wanted.paused && Date.now() - this.pauseAdoptedAt < OFFLINE_AFTER_PAUSE_MS) {
        this.adopt({ paused: false });
      }
    });
    on("playbackBlocked", () => {
      this.blocked = true;
    });
    on("playing", () => {
      // Twitch may have muted itself to be allowed to start, which is not a choice.
      if (!this.started && this.lastReading) {
        this.lastReading.muted = this.attempt((embed) => embed.getMuted()) ?? this.lastReading.muted;
      }

      this.started = true;
      this.startAttempts = 0;
      this.qualitiesExpectedAt = Date.now();
      this.blocked = false;
      this.stalled = false;
      this.offline = false;
      this.pausedOutOfView = false;
    });
    on("play", () => {
      if (this.wanted.paused && this.options.hasInteracted() && !this.isSettling("paused")) {
        this.adopt({ paused: false });
      }
    });
    // Also fires during a quality change, when isPaused() stays false.
    on("pause", () => {
      const outOfView = !this.inView || Date.now() - this.cameIntoViewAt < COMMAND_SETTLE_MS;
      this.later(PAUSE_SETTLE_MS, () => this.handlePause(outOfView));
    });

    this.later(READY_TIMEOUT_MS, () => {
      if (!this.ready) {
        this.fail(
          `Twitch didn't respond. Check your connection, and that ${this.options.parents[0]} is allowed to embed Twitch.`,
        );
      }
    });
  }

  private handleReady() {
    this.ready = true;
    this.qualitiesExpectedAt = Date.now();
    this.apply("muted");
    this.apply("volume");
    if (this.wanted.quality) this.apply("quality");
    this.waitForStart();
    this.apply("paused");
    this.pollTimer ??= window.setInterval(() => this.sync(), POLL_MS);
  }

  /**
   * Changing quality mid-stream can leave Twitch buffering forever. Setting it on
   * a fresh embed always works, so fall back to that.
   */
  private changeQuality() {
    this.apply("quality");

    if (this.qualityTimer !== null) {
      window.clearTimeout(this.qualityTimer);
    }

    this.qualityTimer = this.later(QUALITY_TIMEOUT_MS, () => {
      const playback = this.attempt((player) => player.getPlayerState?.()?.playback);

      if (playback === "Buffering" && !this.wanted.paused && !this.offline) {
        void this.create();
      }
    });
  }

  private apply(field: SyncedField) {
    this.commandedAt[field] = Date.now();
    this.attempt((player) => {
      if (field === "muted") player.setMuted(this.wanted.muted);
      if (field === "volume") player.setVolume(this.wanted.volume);
      if (field === "quality") player.setQuality(this.wanted.quality || "auto");
      if (field === "paused" && this.wanted.paused) player.pause();
      if (field === "paused" && !this.wanted.paused) player.play();
    });
  }

  /** Twitch throws on some calls depending on the stream's state. */
  private attempt<T>(action: (player: TwitchEmbed.PlayerInstance) => T): T | undefined {
    try {
      return this.player ? action(this.player) : undefined;
    } catch {
      return undefined;
    }
  }

  /** Reads the embed, copies back changes the viewer made and reports status. */
  sync() {
    if (!this.ready || this.destroyed) {
      return;
    }

    this.restoreAfterInteraction();
    this.adoptReading();

    const soundBlocked = !this.wanted.muted && this.embedMuted && !this.isSettling("muted");

    if (soundBlocked && this.canRestoreSound()) {
      this.soundRetried = true;
      void this.create();
      return;
    }

    this.recoverStart();

    this.updateQualities();

    this.publish({
      status: this.getStatus(),
      soundBlocked,
      qualities: this.qualities,
      error: null,
    });
  }

  /**
   * The list only changes around a start or a change of quality, and can arrive a moment later.
   * Until then it is empty or holds only "auto".
   */
  private updateQualities() {
    const settled = Date.now() - this.qualitiesExpectedAt > COMMAND_SETTLE_MS;

    if (!settled || this.qualities.length < 2) {
      const qualities = this.attempt((player) => player.getQualities()) ?? [];
      this.qualities = qualities.map(({ group, name }) => ({ group, name }));
    }
  }

  private getStatus(): PlayerStatus {
    if (this.offline) return "offline";
    if (this.wanted.paused) return "paused";
    if (this.blocked) return "blocked";
    if (this.stalled) return "stalled";
    if (!this.started) return "starting";
    return this.attempt((player) => player.isPaused()) ? "paused" : "playing";
  }

  /**
   * Once Twitch has muted itself to autoplay, it ignores setMuted(false) for good.
   * An embed created after the first click starts with sound, so rebuild it once.
   */
  private canRestoreSound() {
    return (
      this.options.hasInteracted() && !this.soundRetried && !this.wanted.paused && !this.offline
    );
  }

  /** Browsers allow playback after the first click, so ask again then. */
  private restoreAfterInteraction() {
    if (this.restored || !this.options.hasInteracted()) {
      return;
    }

    this.restored = true;

    if (this.blocked && !this.wanted.paused) {
      this.blocked = false;
      this.waitForStart();
      this.apply("paused");
    }
  }

  private adoptReading() {
    const reading = this.attempt((player) => ({
      muted: player.getMuted(),
      volume: roundVolume(player.getVolume()),
      quality: player.getQuality() ?? "",
    }));
    const previous = this.lastReading;

    if (!reading) {
      return;
    }

    this.embedMuted = reading.muted;
    this.lastReading = reading;

    if (!previous) {
      return;
    }

    if (reading.quality !== previous.quality) this.qualitiesExpectedAt = Date.now();

    // Compare against the value from before our own command until it has settled.
    if (this.isSettling("muted")) reading.muted = previous.muted;
    if (this.isSettling("volume")) reading.volume = previous.volume;
    if (this.isSettling("quality")) reading.quality = previous.quality;

    const changes: Partial<Preferences> = {};
    const changed = (field: keyof Reading) =>
      reading[field] !== previous[field] &&
      reading[field] !== this.wanted[field] &&
      this.options.hasInteracted();

    if (changed("muted")) changes.muted = reading.muted;
    // Volume is unreliable while muted.
    if (!reading.muted && !previous.muted && changed("volume")) changes.volume = reading.volume;
    // Twitch sometimes falls back to "auto" by itself, so that is not a choice.
    if (reading.quality && reading.quality !== "auto" && changed("quality")) {
      changes.quality = reading.quality;
    }

    this.adopt(changes);
  }

  private handlePause(outOfView: boolean) {
    const paused = this.attempt((player) => player.isPaused() && !player.getEnded());

    if (!paused || this.offline || !this.started || this.wanted.paused) {
      return;
    }

    if (outOfView) {
      this.pausedOutOfView = true;
      this.resumeInView();
    } else if (!this.isSettling("paused")) {
      this.pauseAdoptedAt = Date.now();
      this.adopt({ paused: true });
    }

    this.sync();
  }

  private resumeInView() {
    this.later(RESUME_DELAY_MS, () => {
      if (this.inView && this.pausedOutOfView && !this.wanted.paused) {
        this.pausedOutOfView = false;
        this.expectNewStart();
        this.apply("paused");
        this.sync();
      }
    });
  }

  private adopt(changes: Partial<Preferences>) {
    if (Object.keys(changes).length > 0) {
      this.wanted = { ...this.wanted, ...changes };
      this.options.onPreferences(changes);
    }
  }

  private isSettling(field: SyncedField) {
    return Date.now() - (this.commandedAt[field] ?? 0) < COMMAND_SETTLE_MS;
  }

  /** The stream has to start again, with all the usual retries. */
  private expectNewStart() {
    this.started = false;
    this.startAttempts = 0;
    this.waitForStart();
  }

  private waitForStart() {
    this.startedWaitingAt = Date.now();
    this.stalled = false;
  }

  /** Twitch occasionally gets ready and then never plays. Nudge it, then rebuild it. */
  private recoverStart() {
    const waiting =
      !this.started && !this.offline && !this.blocked && !this.stalled && !this.wanted.paused;

    if (!waiting) {
      return;
    }

    // The player cannot start now, so only begin counting once it can.
    if (!this.inView || this.options.isPageHidden()) {
      this.startHeld = true;
      return;
    }
    if (this.startHeld) {
      this.startHeld = false;
      this.waitForStart();
    }

    if (Date.now() - this.startedWaitingAt < START_TIMEOUT_MS) {
      return;
    }

    this.startAttempts += 1;
    this.waitForStart();

    if (this.startAttempts === 1) {
      this.apply("paused");
    } else if (this.startAttempts === 2) {
      void this.create();
    } else {
      this.stalled = true;
    }
  }

  private fail(message: string) {
    this.publish({ ...INITIAL_RUNTIME, status: "error", error: message });
  }

  private publish(runtime: PlayerRuntime) {
    if (JSON.stringify(runtime) !== JSON.stringify(this.runtime)) {
      this.runtime = runtime;
      this.options.onRuntime(runtime);
    }
  }

  private later(delay: number, action: () => void) {
    const timer = window.setTimeout(() => {
      this.timers.delete(timer);
      action();
    }, delay);
    this.timers.add(timer);
    return timer;
  }

  private teardown() {
    this.generation += 1;
    this.timers.forEach((timer) => window.clearTimeout(timer));
    this.timers.clear();

    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    this.attempt((player) => player.destroy?.());
    this.player = null;
    this.options.host.replaceChildren();
    this.lastReading = null;
    this.qualities = [];
    this.embedMuted = false;
    this.ready = false;
    this.offline = false;
    this.blocked = false;
    this.started = false;
    this.stalled = false;
    this.pausedOutOfView = false;
  }
}
