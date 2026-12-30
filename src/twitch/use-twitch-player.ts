import { useEffect, useEffectEvent, useRef } from "react";

import type { Preferences } from "../state/types";
import type { PlayerRuntime } from "./runtime";
import { loadTwitchEmbedScript } from "./script-loader";
import { TwitchSession } from "./session";

interface UseTwitchPlayerOptions {
  channel: string;
  preferences: Preferences;
  /** Change this to rebuild the embed. */
  reloadToken?: number;
  /** Null once the embed is gone. */
  onRuntime?: (runtime: PlayerRuntime | null) => void;
  onPreferences: (preferences: Partial<Preferences>) => void;
}

function hasInteracted() {
  // Clicks inside an embed count too. Assume yes where the browser can't say.
  return navigator.userActivation?.hasBeenActive ?? true;
}

/** Twitch only starts a player once about half of it is visible. */
const IN_VIEW_RATIO = 0.5;

/** Mounts a Twitch embed in the returned ref and keeps it in line with preferences. */
export function useTwitchPlayer(options: UseTwitchPlayerOptions) {
  const { channel, preferences, reloadToken } = options;
  const hostRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<TwitchSession | null>(null);

  const onRuntime = useEffectEvent((runtime: PlayerRuntime | null) => options.onRuntime?.(runtime));
  const onPreferences = useEffectEvent((changes: Partial<Preferences>) =>
    options.onPreferences(changes),
  );
  const createSession = useEffectEvent(
    (host: HTMLElement) =>
      new TwitchSession({
        host,
        channel,
        parents: [window.location.hostname],
        preferences,
        loadTwitch: loadTwitchEmbedScript,
        hasInteracted,
        isPageHidden: () => document.hidden,
        onRuntime,
        onPreferences,
      }),
  );

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const session = createSession(hostRef.current);
    // The first click on the page is what lets blocked players start.
    const sync = () => session.sync();

    sessionRef.current = session;
    window.addEventListener("click", sync);
    window.addEventListener("keydown", sync);

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (entry) session.setInView(entry.intersectionRatio >= IN_VIEW_RATIO);
      },
      { threshold: IN_VIEW_RATIO },
    );
    observer.observe(hostRef.current);

    return () => {
      observer.disconnect();
      window.removeEventListener("click", sync);
      window.removeEventListener("keydown", sync);
      session.destroy();
      sessionRef.current = null;
      onRuntime(null);
    };
  }, [channel, reloadToken]);

  useEffect(() => {
    sessionRef.current?.setPreferences(preferences);
  }, [preferences]);

  return hostRef;
}
