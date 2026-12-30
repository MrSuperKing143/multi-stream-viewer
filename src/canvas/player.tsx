import type { SlotRect } from "../layout/solve";
import type { Preferences, Stream } from "../state/types";
import type { PlayerRuntime } from "../twitch/runtime";
import { useTwitchPlayer } from "../twitch/use-twitch-player";
import styles from "./canvas.module.css";

interface PlayerProps {
  stream: Stream;
  rect: SlotRect;
  reloadToken: number;
  onPreferences: (preferences: Partial<Preferences>) => void;
  onRuntime: (runtime: PlayerRuntime | null) => void;
}

/** An empty box that Twitch puts its player in. */
export function Player({ stream, rect, reloadToken, onPreferences, onRuntime }: PlayerProps) {
  const hostRef = useTwitchPlayer({
    channel: stream.channel,
    preferences: stream,
    reloadToken,
    onPreferences,
    onRuntime,
  });
  const { left, top, width, height } = rect;

  return (
    <div
      className={styles.player}
      data-channel={stream.channel}
      ref={hostRef}
      style={{ left, top, width, height }}
    />
  );
}
