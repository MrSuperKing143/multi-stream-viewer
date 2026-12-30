import type { Placement } from "../state/slots";
import type { Stream } from "../state/types";
import type { PlayerRuntime } from "../twitch/runtime";

export function describePlacement(placement: Placement): string {
  switch (placement.type) {
    case "slot":
      return `Slot ${placement.number}`;
    case "parked":
      return "Parked";
    case "off":
      return "Off";
  }
}

/** What the user should know about a stream on the canvas, or null while all is well. */
export function describeStatus(runtime: PlayerRuntime | undefined): string | null {
  switch (runtime?.status) {
    case "playing":
      return runtime.soundBlocked ? "Click the page for sound" : null;
    case "paused":
      return null;
    case "offline":
      return "Offline";
    case "blocked":
      return "Click the page to start";
    case "stalled":
      return "Didn’t start, try Reload";
    case "error":
      return "Couldn’t load";
    default:
      return "Loading";
  }
}

/** Whether sound from this stream is actually reaching the user. */
export function isAudible(stream: Stream, runtime: PlayerRuntime | undefined): boolean {
  return (
    runtime?.status === "playing" && !runtime.soundBlocked && !stream.muted && stream.volume > 0
  );
}
