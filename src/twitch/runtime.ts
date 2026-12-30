export type PlayerStatus =
  | "loading"
  | "starting"
  | "playing"
  | "paused"
  | "offline"
  /** The browser refused to autoplay until the user interacts with the page. */
  | "blocked"
  /** Twitch loaded but never started, even after a retry. */
  | "stalled"
  | "error";

export interface QualityOption {
  group: string;
  name: string;
}

/** What the player is actually doing. Never saved. */
export interface PlayerRuntime {
  status: PlayerStatus;
  /** The browser is holding this player muted although it should be audible. */
  soundBlocked: boolean;
  qualities: QualityOption[];
  error: string | null;
}
