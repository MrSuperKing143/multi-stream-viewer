import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_PREFERENCES } from "../state/reducer";
import type { Preferences } from "../state/types";
import type { PlayerRuntime } from "./runtime";
import { TwitchSession } from "./session";

/** Behaves like the parts of Twitch's embed that the session relies on. */
class FakePlayer implements TwitchEmbed.PlayerInstance {
  static all: FakePlayer[] = [];
  static startsOnPlay = true;

  calls: string[] = [];
  destroyed = false;
  muted: boolean;
  volume = 0.5;
  quality = "auto";
  paused = true;
  ended = false;
  playback = "Playing";
  autoMuted = false;
  private listeners: Record<string, Array<() => void>> = {};

  constructor(
    _: HTMLElement,
    public options: TwitchEmbed.PlayerOptions,
  ) {
    this.muted = options.muted ?? false;
    FakePlayer.all.push(this);
  }

  static get latest() {
    return FakePlayer.all.at(-1)!;
  }

  emit(event: string) {
    this.listeners[event]?.forEach((listener) => listener());
  }

  play() {
    this.calls.push("play");
    this.paused = false;
    if (FakePlayer.startsOnPlay) {
      this.emit("play");
      this.emit("playing");
    }
  }

  /** Starts the way Twitch does when the browser only allows silent autoplay. */
  playMutedByBrowser() {
    this.muted = true;
    this.autoMuted = true;
    this.paused = false;
    this.emit("play");
    this.emit("playing");
  }

  pause() {
    this.calls.push("pause");
    this.paused = true;
    this.emit("pause");
  }

  setMuted(muted: boolean) {
    this.calls.push(`muted=${muted}`);
    // The real embed ignores this for good after muting itself.
    this.muted = this.autoMuted || muted;
  }

  setVolume(volume: number) {
    this.calls.push(`volume=${volume}`);
    this.volume = volume;
  }

  setQuality(quality: string) {
    this.calls.push(`quality=${quality}`);
    this.quality = quality;
  }

  getMuted = () => this.muted;
  getVolume = () => this.volume;
  getQuality = () => this.quality;
  qualities = [
    { group: "auto", name: "Auto" },
    { group: "480p30", name: "480p" },
  ];
  qualityRequests = 0;
  getQualities = () => {
    this.qualityRequests += 1;
    return this.qualities;
  };
  isPaused = () => this.paused;
  getEnded = () => this.ended;
  getPlayerState = () => ({ playback: this.playback });
  destroy = () => void (this.destroyed = true);
  addEventListener = (event: string, callback: () => void) =>
    void (this.listeners[event] ??= []).push(callback);
  removeEventListener = () => undefined;
}

const twitch: TwitchEmbed.Namespace = { Player: FakePlayer };

async function start({
  preferences = {},
  interacted = true,
  loadTwitch = () => Promise.resolve(twitch),
}: {
  preferences?: Partial<Preferences>;
  interacted?: boolean;
  loadTwitch?: () => Promise<TwitchEmbed.Namespace>;
} = {}) {
  const page = { interacted, hidden: false };
  const runtimes: PlayerRuntime[] = [];
  const adopted: Array<Partial<Preferences>> = [];
  let wanted = { ...DEFAULT_PREFERENCES, ...preferences };
  const session = new TwitchSession({
    host: { replaceChildren: () => undefined } as unknown as HTMLElement,
    channel: "foo",
    parents: ["localhost"],
    preferences: wanted,
    loadTwitch,
    hasInteracted: () => page.interacted,
    isPageHidden: () => page.hidden,
    onRuntime: (runtime) => runtimes.push(runtime),
    // As in the app, an adopted change comes straight back as a preference.
    onPreferences: (changes) => {
      adopted.push(changes);
      wanted = { ...wanted, ...changes };
      session.setPreferences(wanted);
    },
  });
  await vi.advanceTimersByTimeAsync(0);

  return {
    session,
    page,
    adopted,
    player: FakePlayer.latest,
    status: () => runtimes[runtimes.length - 1]?.status,
    runtime: () => runtimes.at(-1)!,
    set: (changes: Partial<Preferences>) => {
      wanted = { ...wanted, ...changes };
      session.setPreferences(wanted);
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  vi.stubGlobal("window", globalThis);
  FakePlayer.all = [];
  FakePlayer.startsOnPlay = true;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("driving the embed", () => {
  it("applies saved preferences once ready, then only what changes", async () => {
    const { player, set, status } = await start({ preferences: { volume: 0.3, quality: "480p30" } });
    expect(player.options).toMatchObject({ channel: "foo", autoplay: true, muted: false });
    player.emit("ready");
    expect(player.calls).toEqual(["muted=false", "volume=0.3", "quality=480p30", "play"]);
    expect(status()).toBe("playing");

    player.calls = [];
    set({ muted: true });
    set({ muted: true });
    set({ paused: true });
    expect(player.calls).toEqual(["muted=true", "pause"]);
    expect(status()).toBe("paused");
  });

  it("asks for the qualities when playback starts and when the quality changes, not all the time", async () => {
    const { player, runtime } = await start();
    const all = player.qualities;
    // As on Twitch, where the rest of the list arrives later.
    player.qualities = all.slice(0, 1);
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    expect(runtime().qualities).toEqual(all.slice(0, 1));
    player.qualities = all;
    await vi.advanceTimersByTimeAsync(3000);
    expect(runtime().qualities).toEqual(all);

    player.qualityRequests = 0;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(player.qualityRequests).toBe(0);

    player.quality = "480p30";
    player.qualities = [...all, { group: "160p30", name: "160p" }];
    await vi.advanceTimersByTimeAsync(3000);
    expect(runtime().qualities).toHaveLength(3);
  });

  it("sends nothing before the embed is ready", async () => {
    const { player, set } = await start();
    set({ muted: true });
    expect(player.calls).toEqual([]);
    player.emit("ready");
    expect(player.muted).toBe(true);
  });

  it("stops everything when destroyed, even while loading", async () => {
    const { session, player, adopted } = await start();
    session.destroy();
    player.emit("ready");
    player.pause();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(player.destroyed).toBe(true);
    expect(player.calls).toEqual(["pause"]);
    expect(adopted).toEqual([]);
  });
});

describe("copying changes back from the embed", () => {
  it("keeps a pause, mute, volume and quality set in Twitch's own controls", async () => {
    const { player, adopted } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    expect(adopted).toEqual([]);

    player.pause();
    await vi.advanceTimersByTimeAsync(2000);
    player.play();
    await vi.advanceTimersByTimeAsync(2000);
    player.volume = 0.7;
    await vi.advanceTimersByTimeAsync(2000);
    player.quality = "160p30";
    await vi.advanceTimersByTimeAsync(2000);
    player.muted = true;
    await vi.advanceTimersByTimeAsync(2000);
    expect(adopted).toEqual([
      { paused: true },
      { paused: false },
      { volume: 0.7 },
      { quality: "160p30" },
      { muted: true },
    ]);
  });

  it("does not mistake Twitch falling back to automatic quality for a choice", async () => {
    const { player, adopted } = await start({ preferences: { quality: "480p30" } });
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    player.quality = "auto";
    await vi.advanceTimersByTimeAsync(5000);
    expect(adopted).toEqual([]);
  });

  it("does not mistake the pause event of a quality change for a pause", async () => {
    const { player, set, adopted } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    set({ quality: "480p30" });
    player.emit("pause");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(adopted).toEqual([]);
    expect(FakePlayer.all).toHaveLength(1);
  });

  it("does not record an offline channel as paused", async () => {
    FakePlayer.startsOnPlay = false;
    const { player, adopted, status } = await start();
    player.emit("ready");
    player.emit("offline");
    player.paused = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(status()).toBe("offline");
    expect(adopted).toEqual([]);
    expect(FakePlayer.all).toHaveLength(1);
  });

  it("does not record the end of a stream as a pause, however late Twitch says so", async () => {
    const quick = await start();
    quick.player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    quick.player.pause();
    quick.player.emit("offline");
    await vi.advanceTimersByTimeAsync(5000);
    expect(quick.adopted).toEqual([]);

    const late = await start();
    late.player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    late.player.pause();
    await vi.advanceTimersByTimeAsync(5000);
    late.player.emit("offline");
    expect(late.adopted).toEqual([{ paused: true }, { paused: false }]);
  });

  it("ignores stale readings while a volume slider is moving", async () => {
    const { player, set, adopted } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);

    for (const volume of [0.2, 0.3, 0.4, 0.5]) {
      set({ volume });
      player.volume = volume - 0.1;
      await vi.advanceTimersByTimeAsync(700);
    }
    player.volume = 0.5;
    await vi.advanceTimersByTimeAsync(5000);
    expect(adopted).toEqual([]);
  });
});

describe("scrolling a player out of view, which makes Twitch pause it", () => {
  it("saves nothing, and plays again once the player is back", async () => {
    const { session, player, adopted, status } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);

    session.setInView(false);
    player.pause();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(adopted).toEqual([]);
    expect(status()).toBe("paused");

    player.calls = [];
    session.setInView(true);
    // Twitch ignores a play command that comes too soon.
    expect(player.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(player.calls).toEqual(["play"]);
    expect(status()).toBe("playing");
    expect(FakePlayer.all).toHaveLength(1);
  });

  it("also handles a pause that Twitch reports just after the player is back", async () => {
    const { session, player, adopted, status } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    session.setInView(false);
    await vi.advanceTimersByTimeAsync(300);
    session.setInView(true);
    player.pause();
    await vi.advanceTimersByTimeAsync(3000);
    expect(adopted).toEqual([]);
    expect(status()).toBe("playing");
  });

  it("plays again however quickly the player goes out of view and back", async () => {
    const { session, player, adopted, status } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    for (let round = 0; round < 3; round++) {
      session.setInView(false);
      player.pause();
      await vi.advanceTimersByTimeAsync(1000);
      session.setInView(true);
      await vi.advanceTimersByTimeAsync(1000);
      expect(status()).toBe("playing");
      await vi.advanceTimersByTimeAsync(200);
    }
    expect(adopted).toEqual([]);
  });

  it("retries a player that does not play again by itself", async () => {
    const { session, player } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    session.setInView(false);
    player.pause();
    await vi.advanceTimersByTimeAsync(5000);
    FakePlayer.startsOnPlay = false;
    session.setInView(true);
    await vi.advanceTimersByTimeAsync(19_000);
    expect(FakePlayer.all).toHaveLength(2);
  });

  it("leaves a stream paused if the user paused it", async () => {
    const { session, player, set, adopted } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    session.setInView(false);
    player.pause();
    await vi.advanceTimersByTimeAsync(5000);
    set({ paused: true });
    player.calls = [];
    session.setInView(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(player.calls).toEqual([]);

    // Back in view for a while, a pause is the user's again.
    set({ paused: false });
    await vi.advanceTimersByTimeAsync(5000);
    player.pause();
    await vi.advanceTimersByTimeAsync(2000);
    expect(adopted).toEqual([{ paused: true }]);
  });
});

describe("when the browser blocks autoplay", () => {
  it("starts by itself after the first interaction and saves nothing", async () => {
    FakePlayer.startsOnPlay = false;
    const { session, page, player, adopted, status } = await start({ interacted: false });
    player.emit("ready");
    player.paused = true;
    player.emit("playbackBlocked");
    await vi.advanceTimersByTimeAsync(30_000);
    expect(status()).toBe("blocked");

    FakePlayer.startsOnPlay = true;
    page.interacted = true;
    session.sync();
    expect(status()).toBe("playing");
    expect(adopted).toEqual([]);
  });

  it("rebuilds the embed to restore sound the browser took away", async () => {
    FakePlayer.startsOnPlay = false;
    const { session, page, player, adopted, runtime, status } = await start({ interacted: false });
    player.emit("ready");
    player.playMutedByBrowser();
    await vi.advanceTimersByTimeAsync(5000);
    expect(runtime()).toMatchObject({ status: "playing", soundBlocked: true });
    expect(FakePlayer.all).toHaveLength(1);

    FakePlayer.startsOnPlay = true;
    page.interacted = true;
    session.sync();
    await vi.advanceTimersByTimeAsync(0);
    expect(player.destroyed).toBe(true);
    FakePlayer.latest.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    expect(FakePlayer.all).toHaveLength(2);
    expect(FakePlayer.latest.muted).toBe(false);
    expect(status()).toBe("playing");
    expect(runtime().soundBlocked).toBe(false);
    expect(adopted).toEqual([]);
  });

  it("rebuilds for sound only once if the browser still refuses", async () => {
    FakePlayer.startsOnPlay = false;
    const { player, adopted, runtime } = await start();
    player.emit("ready");
    player.playMutedByBrowser();
    await vi.advanceTimersByTimeAsync(3000);
    expect(FakePlayer.all).toHaveLength(2);

    FakePlayer.latest.emit("ready");
    FakePlayer.latest.playMutedByBrowser();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(FakePlayer.all).toHaveLength(2);
    expect(runtime().soundBlocked).toBe(true);
    expect(adopted).toEqual([]);
  });

  it("does not save Twitch muting itself as a choice when clicked while starting", async () => {
    FakePlayer.startsOnPlay = false;
    const { page, player, adopted } = await start({ interacted: false });
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(1200);
    player.playMutedByBrowser();
    page.interacted = true;
    await vi.advanceTimersByTimeAsync(5000);
    expect(adopted).toEqual([]);
  });

  it("leaves a paused stream alone until it is played", async () => {
    FakePlayer.startsOnPlay = false;
    const { page, player, set } = await start({ interacted: false });
    player.emit("ready");
    player.playMutedByBrowser();
    await vi.advanceTimersByTimeAsync(5000);
    page.interacted = true;
    set({ paused: true });
    await vi.advanceTimersByTimeAsync(5000);
    expect(FakePlayer.all).toHaveLength(1);
    set({ paused: false });
    await vi.advanceTimersByTimeAsync(5000);
    expect(FakePlayer.all).toHaveLength(2);
  });
});

describe("recovering from problems", () => {
  it("nudges, then rebuilds, then gives up on an embed that never starts", async () => {
    FakePlayer.startsOnPlay = false;
    const { player, status } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(9000);
    expect(player.calls.filter((call) => call === "play")).toHaveLength(2);
    expect(status()).toBe("starting");

    await vi.advanceTimersByTimeAsync(9000);
    expect(player.destroyed).toBe(true);
    expect(FakePlayer.all).toHaveLength(2);

    FakePlayer.latest.emit("ready");
    await vi.advanceTimersByTimeAsync(9000);
    expect(status()).toBe("stalled");
    expect(FakePlayer.all).toHaveLength(2);
  });

  it.each(["in a background tab", "out of view"])("waits for a player %s, which cannot start", async (where) => {
    FakePlayer.startsOnPlay = false;
    const { session, page, player, status } = await start();
    const setCanStart = (canStart: boolean) => {
      if (where === "out of view") session.setInView(canStart);
      else page.hidden = !canStart;
    };
    setCanStart(false);
    player.emit("ready");
    player.calls = [];
    await vi.advanceTimersByTimeAsync(120_000);
    expect(player.calls).toEqual([]);
    expect(status()).toBe("starting");

    // It then gets the whole time to start by itself, before the usual retry.
    setCanStart(true);
    await vi.advanceTimersByTimeAsync(7000);
    expect(player.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(player.calls).toEqual(["play"]);
    expect(FakePlayer.all).toHaveLength(1);
  });

  it("retries again on a later slow start, once the stream has played", async () => {
    FakePlayer.startsOnPlay = false;
    const { player, set, status } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(18_000);
    expect(FakePlayer.all).toHaveLength(2);
    FakePlayer.startsOnPlay = true;
    FakePlayer.latest.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    expect(status()).toBe("playing");

    // A hanging quality change rebuilds the embed, which is slow to start again.
    FakePlayer.startsOnPlay = false;
    set({ quality: "480p30" });
    FakePlayer.latest.playback = "Buffering";
    await vi.advanceTimersByTimeAsync(4000);
    expect(FakePlayer.all).toHaveLength(3);
    FakePlayer.latest.emit("ready");
    await vi.advanceTimersByTimeAsync(9000);
    expect(status()).toBe("starting");
    expect(FakePlayer.latest.calls.filter((call) => call === "play")).toHaveLength(2);
  });

  it("retries a stream that comes back online and does not start by itself", async () => {
    const { player, adopted, status } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    FakePlayer.startsOnPlay = false;
    player.paused = true;
    player.emit("offline");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(status()).toBe("offline");

    player.calls = [];
    player.emit("online");
    expect(status()).toBe("starting");
    await vi.advanceTimersByTimeAsync(9000);
    expect(player.calls).toEqual(["play"]);
    await vi.advanceTimersByTimeAsync(9000);
    expect(FakePlayer.all).toHaveLength(2);
    expect(adopted).toEqual([]);
  });

  it("leaves a playing stream alone when Twitch says it is online", async () => {
    const { player, status } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    player.calls = [];
    // Twitch sends this on every normal start, too.
    player.emit("online");
    expect(status()).toBe("playing");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(player.calls).toEqual([]);
    expect(FakePlayer.all).toHaveLength(1);
  });

  it("rebuilds an embed that hangs on a quality change, keeping the choice", async () => {
    const { player, set, status } = await start();
    player.emit("ready");
    await vi.advanceTimersByTimeAsync(5000);
    set({ quality: "480p30" });
    player.playback = "Buffering";
    await vi.advanceTimersByTimeAsync(6000);
    expect(player.destroyed).toBe(true);

    FakePlayer.latest.emit("ready");
    expect(FakePlayer.latest.calls).toContain("quality=480p30");
    expect(status()).toBe("playing");
    await vi.advanceTimersByTimeAsync(30_000);
    expect(FakePlayer.all).toHaveLength(2);
  });

  it("explains when Twitch never responds, and recovers if it does", async () => {
    const { player, runtime, status } = await start();
    await vi.advanceTimersByTimeAsync(21_000);
    expect(runtime()).toMatchObject({ status: "error", error: expect.stringContaining("localhost") as string });
    player.emit("ready");
    expect(status()).toBe("playing");
  });

  it("reports a script that fails to load", async () => {
    const { runtime } = await start({ loadTwitch: () => Promise.reject(new Error("blocked")) });
    expect(runtime()).toMatchObject({ status: "error", error: "blocked" });
  });
});
