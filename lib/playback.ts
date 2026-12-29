import type { PlayerRuntime, ViewerPlayer } from "@/types/viewer";

/** Whether sound from this stream is actually reaching the viewer. */
export function isAudible({ preferences }: ViewerPlayer, runtime: PlayerRuntime | undefined) {
  return (
    runtime?.status === "playing" &&
    !runtime.soundBlocked &&
    !preferences.muted &&
    !preferences.hidden &&
    preferences.volume > 0
  );
}
