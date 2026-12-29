import { createDefaultState, sanitizeState } from "@/lib/viewer-state";
import type { ViewerState } from "@/types/viewer";

export const STORAGE_KEY = "multi-stream-viewer:v2";
/** Read once to migrate, and never written, so an older build still works. */
export const LEGACY_STORAGE_KEY = "multi-stream-viewer:v1";

function readJson(key: string): unknown {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

interface LegacyPlayer {
  layout?: { zIndex?: number };
  preferences?: { paused?: boolean };
}

/** Converts v1, which stored list order in `layout.zIndex`. */
export function migrateLegacyState(input: unknown): ViewerState | null {
  const envelope = input as { state?: Record<string, unknown> } | null;
  const state = envelope?.state;

  if (!state || !Array.isArray(state.players) || state.players.length === 0) {
    return null;
  }

  const players = (state.players as LegacyPlayer[])
    .filter((player) => player && typeof player === "object")
    .sort((left, right) => (left.layout?.zIndex ?? 0) - (right.layout?.zIndex ?? 0))
    .map((player) => ({
      ...player,
      rect: player.layout,
      // v1 recorded offline streams as paused, so its value cannot be trusted.
      preferences: { ...player.preferences, paused: false },
    }));
  const settings = state.settings as { streamStackOrder?: string } | undefined;

  return sanitizeState({
    players,
    selectedPlayerId: state.selectedPlayerId,
    chatPlayerId: state.selectedChatPlayerId,
    // v1 always filled in a default chat, so it says nothing about intent.
    defaultChatPlayerId: null,
    settings: {
      ...settings,
      layoutMode: "free",
      stackOrder:
        settings?.streamStackOrder === "top-above-bottom" ? "first-on-top" : "last-on-top",
    },
  });
}

export function loadViewerState(): ViewerState {
  const stored = readJson(STORAGE_KEY);

  if (stored) {
    return sanitizeState(stored);
  }

  return migrateLegacyState(readJson(LEGACY_STORAGE_KEY)) ?? createDefaultState();
}

/** Returns false when the browser refuses, such as when storage is full. */
export function saveViewerState(state: ViewerState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
