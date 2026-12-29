export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

/** What the viewer asked for. The embed is driven towards this. */
export interface PlayerPreferences {
  muted: boolean;
  volume: number;
  paused: boolean;
  hidden: boolean;
  /** Twitch quality group, such as "auto" or "480p30". Empty means never set. */
  quality: string;
}

export interface ViewerPlayer {
  id: string;
  channel: string;
  /** Position in the Free layout, relative to `ViewerState.canvas`. */
  rect: Rect;
  preferences: PlayerPreferences;
}

export type LayoutMode = "grid" | "focus" | "free";
export type StackOrder = "last-on-top" | "first-on-top";

export interface ViewerSettings {
  layoutMode: LayoutMode;
  snapToGrid: boolean;
  gridSize: number;
  showGrid: boolean;
  stackOrder: StackOrder;
  chatFollowsSelection: boolean;
  sidebarOpen: boolean;
}

export interface ViewerState {
  /** Array order is the viewer's order: list, grid position and stacking. */
  players: ViewerPlayer[];
  /** Canvas size that every `player.rect` was saved against. */
  canvas: Size | null;
  selectedPlayerId: string | null;
  chatPlayerId: string | null;
  /** Chat to open on load. Null reopens whichever chat was last active. */
  defaultChatPlayerId: string | null;
  settings: ViewerSettings;
}

export type PlayerStatus =
  | "loading"
  | "starting"
  | "playing"
  | "paused"
  | "offline"
  /** The browser refused to autoplay until the viewer interacts with the page. */
  | "blocked"
  /** Twitch loaded but never started, even after a retry. */
  | "stalled"
  | "error";

export interface QualityOption {
  group: string;
  name: string;
}

/** What the embed is actually doing. Never persisted. */
export interface PlayerRuntime {
  status: PlayerStatus;
  /** The browser is holding this player muted although it should be audible. */
  soundBlocked: boolean;
  qualities: QualityOption[];
  error: string | null;
}
