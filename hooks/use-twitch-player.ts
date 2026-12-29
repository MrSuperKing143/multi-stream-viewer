import { useEffect, useEffectEvent, useRef } from "react";

import { resolveParentDomains } from "@/lib/twitch-config";
import { loadTwitchEmbedScript } from "@/lib/twitch-script-loader";
import { TwitchSession } from "@/lib/twitch-session";
import type { PlayerPreferences, PlayerRuntime } from "@/types/viewer";

interface UseTwitchPlayerOptions {
  channel: string;
  preferences: PlayerPreferences;
  /** Change this to rebuild the embed. */
  reloadToken: number;
  /** Null once the embed is gone. */
  onRuntime: (runtime: PlayerRuntime | null) => void;
  onPreferences: (preferences: Partial<PlayerPreferences>) => void;
}

function hasInteracted() {
  // Clicks inside an embed count too. Assume yes where the browser can't say.
  return navigator.userActivation?.hasBeenActive ?? true;
}

/** Mounts a Twitch embed in the returned ref and keeps it in line with preferences. */
export function useTwitchPlayer(options: UseTwitchPlayerOptions) {
  const { channel, preferences, reloadToken } = options;
  const hostRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<TwitchSession | null>(null);

  const onRuntime = useEffectEvent((runtime: PlayerRuntime | null) => options.onRuntime(runtime));
  const onPreferences = useEffectEvent((changes: Partial<PlayerPreferences>) =>
    options.onPreferences(changes),
  );
  const createSession = useEffectEvent(
    (host: HTMLElement) =>
      new TwitchSession({
        host,
        channel,
        parents: resolveParentDomains(),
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
    // The first click on the page is what lets blocked players start.
    const sync = () => session.sync();

    sessionRef.current = session;
    window.addEventListener("click", sync);
    window.addEventListener("keydown", sync);

    return () => {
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
