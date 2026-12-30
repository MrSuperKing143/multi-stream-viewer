import type { Layout } from "../layout/types";

/** What the user asked a player to do. Never record here what the player happens to be doing. */
export interface Preferences {
  muted: boolean;
  /** 0 to 1. */
  volume: number;
  paused: boolean;
  /** Twitch quality group, such as "480p30". Empty until the user picks one. */
  quality: string;
}

export interface Stream extends Preferences {
  /** Also the stream's id. */
  channel: string;
  /** Taken off the canvas by the user. */
  offCanvas: boolean;
}

/** Everything that is saved. */
export interface AppState {
  /** List order, which is also slot order. */
  streams: Stream[];
  /** Shown in the largest slot while set. */
  focusedChannel: string | null;
  /** The user's own. Built-in layouts live in code. */
  layouts: Layout[];
  activeLayoutId: string;
  /** False until the user chooses a layout. */
  layoutPicked: boolean;
  chatChannel: string | null;
  sidebarOpen: boolean;
}
