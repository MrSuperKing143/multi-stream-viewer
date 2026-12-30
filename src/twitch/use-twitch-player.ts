import { useEffect, useEffectEvent, useRef } from "react";

import type { Preferences } from "../state/types";
import { hasInteracted, onFirstInteraction } from "./interaction";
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
        onRuntime,
        onPreferences,
      }),
  );

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const session = createSession(hostRef.current);
    sessionRef.current = session;
    // The first click on the page is what lets blocked players start.
    const stopWaiting = onFirstInteraction(window, hasInteracted, () => session.sync());

    let inView = true;
    const updateVisible = () => session.setVisible(inView && !document.hidden);
    updateVisible();
    document.addEventListener("visibilitychange", updateVisible);
    const observer = new IntersectionObserver(
      (entries) => {
        inView = (entries.at(-1)?.intersectionRatio ?? 0) >= IN_VIEW_RATIO;
        updateVisible();
      },
      { threshold: IN_VIEW_RATIO },
    );
    observer.observe(hostRef.current);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateVisible);
      stopWaiting();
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
