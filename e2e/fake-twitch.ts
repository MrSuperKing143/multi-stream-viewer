import type { Page } from "@playwright/test";

interface FakePlayer extends TwitchEmbed.PlayerInstance {
  /** Sends one of Twitch's events, such as "offline". */
  emit: (event: string) => void;
}

declare global {
  interface Window {
    /** The newest player for each channel. */
    fakePlayers?: Record<string, FakePlayer>;
  }
}

/** Runs in the page in place of Twitch's script. It cannot use anything outside itself. */
function installFakeTwitch() {
  class Player {
    private frame = document.createElement("iframe");
    private listeners: Record<string, (() => void)[]> = {};
    private paused = true;
    private muted: boolean;
    private volume = 0.5;
    private quality = "auto";

    constructor(host: HTMLElement, options: TwitchEmbed.PlayerOptions) {
      this.muted = options.muted ?? false;
      // Like Twitch, load a page of its own, so that every reload is a request the test can count.
      this.frame.src = `https://player.twitch.tv/?channel=${options.channel}&parent=${options.parent.join()}`;
      this.frame.allow = "autoplay; fullscreen";
      this.frame.onload = () => this.emit("ready");
      host.append(this.frame);
      window.fakePlayers = { ...window.fakePlayers, [options.channel ?? ""]: this };
    }

    emit(event: string) {
      this.listeners[event]?.forEach((listener) => listener());
    }

    play() {
      this.paused = false;
      this.emit("play");
      this.emit("playing");
    }

    pause() {
      this.paused = true;
      this.emit("pause");
    }

    setMuted = (muted: boolean) => void (this.muted = muted);
    getMuted = () => this.muted;
    setVolume = (volume: number) => void (this.volume = volume);
    getVolume = () => this.volume;
    setQuality = (quality: string) => void (this.quality = quality);
    getQuality = () => this.quality;
    getQualities = () => [
      { group: "auto", name: "Auto" },
      { group: "480p30", name: "480p" },
    ];
    isPaused = () => this.paused;
    getEnded = () => false;
    getPlayerState = () => ({ playback: "Playing" });
    destroy = () => this.frame.remove();
    addEventListener = (event: string, listener: () => void) =>
      void (this.listeners[event] ??= []).push(listener);
    removeEventListener = () => undefined;
  }

  window.Twitch = { Player };
}

/**
 * Replaces everything on twitch.tv. The returned lists get a channel each time a player's or a
 * chat's page loads, so one that reloads or is rebuilt appears twice.
 */
export async function fakeTwitch(page: Page): Promise<{ players: string[]; chats: string[] }> {
  const players: string[] = [];
  const chats: string[] = [];

  await page.route("https://player.twitch.tv/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/js/embed/v1.js") {
      return route.fulfill({
        contentType: "text/javascript",
        body: `(${installFakeTwitch.toString()})()`,
      });
    }
    players.push(url.searchParams.get("channel") ?? "");
    return route.fulfill({ contentType: "text/html", body: "<body style='background: #246'>" });
  });

  await page.route("https://www.twitch.tv/embed/**", (route) => {
    const channel = new URL(route.request().url()).pathname.split("/")[2] ?? "";
    chats.push(channel);
    return route.fulfill({ contentType: "text/html", body: `<body style="color: white">${channel}` });
  });

  return { players, chats };
}
