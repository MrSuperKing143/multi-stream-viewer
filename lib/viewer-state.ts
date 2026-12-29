import {
  arrange,
  clamp,
  clampRect,
  DEFAULT_PLAYER_SIZE,
  findOpenRect,
  fitRect,
  gridRects,
  snapRect,
} from "@/lib/layout";
import type {
  PlayerPreferences,
  Rect,
  Size,
  ViewerPlayer,
  ViewerSettings,
  ViewerState,
} from "@/types/viewer";

export const GRID_SIZE_RANGE = { min: 8, max: 96 };

export const DEFAULT_SETTINGS: ViewerSettings = {
  layoutMode: "grid",
  snapToGrid: false,
  gridSize: 24,
  showGrid: true,
  stackOrder: "last-on-top",
  chatFollowsSelection: false,
  sidebarOpen: true,
};

export const DEFAULT_PREFERENCES: PlayerPreferences = {
  muted: false,
  volume: 0.1,
  paused: false,
  hidden: false,
  quality: "",
};

const FALLBACK_CANVAS: Size = { width: 1280, height: 720 };

export function createDefaultState(): ViewerState {
  return {
    players: [],
    canvas: null,
    selectedPlayerId: null,
    chatPlayerId: null,
    defaultChatPlayerId: null,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export type ViewerAction =
  | { type: "add-players"; channels: string[] }
  | { type: "remove-player"; playerId: string }
  | { type: "move-player"; playerId: string; direction: -1 | 1 }
  | { type: "select-player"; playerId: string }
  | { type: "set-preferences"; playerId: string; preferences: Partial<PlayerPreferences> }
  | { type: "set-all-preferences"; preferences: Partial<PlayerPreferences> }
  /** Mutes everything except one stream. */
  | { type: "solo-player"; playerId: string }
  | { type: "set-chat"; playerId: string }
  | { type: "cycle-chat"; direction: -1 | 1 }
  | { type: "set-default-chat"; playerId: string | null }
  | { type: "update-settings"; settings: Partial<ViewerSettings> }
  /** The canvas was measured. Only matters for state saved without a canvas size. */
  | { type: "adopt-canvas"; canvas: Size }
  /** A window was dragged or resized in the Free layout. */
  | { type: "place-player"; playerId: string; rect: Rect; canvas: Size }
  /** Replaces the Free layout with an even grid. */
  | { type: "tidy-layout"; canvas: Size };

/** Re-saves every Free position against `canvas`, so rects and canvas agree. */
function rebase(state: ViewerState, canvas: Size): ViewerState {
  return {
    ...state,
    canvas,
    players: state.players.map((player) => ({
      ...player,
      rect: fitRect(player.rect, state.canvas, canvas),
    })),
  };
}

function updatePreferences(
  player: ViewerPlayer,
  preferences: Partial<PlayerPreferences>,
): ViewerPlayer {
  const next = { ...player.preferences, ...preferences };
  next.volume = clamp(next.volume, 0, 1);

  const changed = (Object.keys(next) as Array<keyof PlayerPreferences>).some(
    (key) => next[key] !== player.preferences[key],
  );

  return changed ? { ...player, preferences: next } : player;
}

function withPlayers(
  state: ViewerState,
  update: (player: ViewerPlayer) => ViewerPlayer,
): ViewerState {
  const players = state.players.map(update);
  return players.some((player, index) => player !== state.players[index])
    ? { ...state, players }
    : state;
}

function hasPlayer(state: ViewerState, playerId: string | null) {
  return state.players.some((player) => player.id === playerId);
}

export function viewerReducer(state: ViewerState, action: ViewerAction): ViewerState {
  switch (action.type) {
    case "add-players": {
      const canvas = state.canvas ?? FALLBACK_CANVAS;
      const players = [...state.players];

      for (const channel of action.channels) {
        if (players.some((player) => player.channel === channel)) {
          continue;
        }

        players.push({
          // A channel can only be added once, so its name is a stable id.
          id: channel,
          channel,
          rect: findOpenRect(
            players.map((player) => player.rect),
            canvas,
          ),
          preferences: { ...DEFAULT_PREFERENCES },
        });
      }

      return {
        ...state,
        players,
        selectedPlayerId: state.selectedPlayerId ?? players[0]?.id ?? null,
        chatPlayerId: state.chatPlayerId ?? players[0]?.id ?? null,
      };
    }

    case "remove-player": {
      const index = state.players.findIndex((player) => player.id === action.playerId);

      if (index < 0) {
        return state;
      }

      const players = state.players.filter((player) => player.id !== action.playerId);
      const neighbour = (players[index] ?? players[index - 1])?.id ?? null;
      const replace = (id: string | null, replacement: string | null) =>
        id === action.playerId ? replacement : id;
      const defaultChatPlayerId = replace(state.defaultChatPlayerId, null);

      return {
        ...state,
        players,
        selectedPlayerId: replace(state.selectedPlayerId, neighbour),
        chatPlayerId: replace(state.chatPlayerId, defaultChatPlayerId ?? neighbour),
        defaultChatPlayerId,
      };
    }

    case "move-player": {
      const from = state.players.findIndex((player) => player.id === action.playerId);
      const to = from + action.direction;

      if (from < 0 || to < 0 || to >= state.players.length) {
        return state;
      }

      const players = [...state.players];
      [players[from], players[to]] = [players[to], players[from]];
      return { ...state, players };
    }

    case "select-player":
      return hasPlayer(state, action.playerId)
        ? {
            ...state,
            selectedPlayerId: action.playerId,
            chatPlayerId: state.settings.chatFollowsSelection
              ? action.playerId
              : state.chatPlayerId,
          }
        : state;

    case "set-preferences":
      return withPlayers(state, (player) =>
        player.id === action.playerId ? updatePreferences(player, action.preferences) : player,
      );

    case "set-all-preferences":
      return withPlayers(state, (player) => updatePreferences(player, action.preferences));

    case "solo-player":
      return withPlayers(state, (player) =>
        updatePreferences(player, { muted: player.id !== action.playerId }),
      );

    case "set-chat":
      return hasPlayer(state, action.playerId)
        ? { ...state, chatPlayerId: action.playerId }
        : state;

    case "cycle-chat": {
      const count = state.players.length;
      const index = state.players.findIndex((player) => player.id === state.chatPlayerId);

      return count === 0
        ? state
        : {
            ...state,
            chatPlayerId: state.players[(Math.max(index, 0) + action.direction + count) % count].id,
          };
    }

    case "set-default-chat":
      return {
        ...state,
        defaultChatPlayerId: hasPlayer(state, action.playerId) ? action.playerId : null,
      };

    case "update-settings":
      return { ...state, settings: { ...state.settings, ...action.settings } };

    case "adopt-canvas":
      return state.canvas ? state : rebase(state, action.canvas);

    case "place-player": {
      const based = rebase(state, action.canvas);
      const { snapToGrid, gridSize } = state.settings;
      const rect = snapToGrid
        ? snapRect(action.rect, gridSize, action.canvas)
        : clampRect(action.rect, action.canvas);

      return withPlayers(based, (player) =>
        player.id === action.playerId ? { ...player, rect } : player,
      );
    }

    case "tidy-layout": {
      const visible = state.players.filter((player) => !player.preferences.hidden);
      const rects = gridRects(visible.length, action.canvas);
      const based = rebase(state, action.canvas);

      return withPlayers(based, (player) => {
        const index = visible.findIndex((candidate) => candidate.id === player.id);
        return index < 0 ? player : { ...player, rect: clampRect(rects[index], action.canvas) };
      });
    }
  }
}

export function arrangeState(state: ViewerState, canvas: Size) {
  return arrange({
    mode: state.settings.layoutMode,
    players: state.players,
    selectedPlayerId: state.selectedPlayerId,
    savedCanvas: state.canvas,
    canvas,
  });
}

function finite(value: unknown, fallback: number) {
  const number = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(number) ? number : fallback;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function boolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function sanitizeSize(value: unknown): Size | null {
  const { width, height } = record(value);
  const size = { width: finite(width, 0), height: finite(height, 0) };
  return size.width > 0 && size.height > 0 ? size : null;
}

function sanitizePlayer(value: unknown, index: number): ViewerPlayer | null {
  const player = record(value);
  const rect = record(player.rect);
  const preferences = record(player.preferences);
  const channel = typeof player.channel === "string" ? player.channel.toLowerCase() : "";
  const offset = 32 + (index % 6) * 36;

  // Goes into embed URLs, so never trust it to still be a plain name.
  if (!/^[a-z0-9_]{2,25}$/.test(channel)) {
    return null;
  }

  return {
    id: typeof player.id === "string" && player.id ? player.id : channel,
    channel,
    rect: {
      x: Math.max(finite(rect.x, offset), 0),
      y: Math.max(finite(rect.y, offset), 0),
      width: finite(rect.width, DEFAULT_PLAYER_SIZE.width),
      height: finite(rect.height, DEFAULT_PLAYER_SIZE.height),
    },
    preferences: {
      muted: boolean(preferences.muted, DEFAULT_PREFERENCES.muted),
      volume: clamp(finite(preferences.volume, DEFAULT_PREFERENCES.volume), 0, 1),
      paused: boolean(preferences.paused, DEFAULT_PREFERENCES.paused),
      hidden: boolean(preferences.hidden, DEFAULT_PREFERENCES.hidden),
      quality: typeof preferences.quality === "string" ? preferences.quality : "",
    },
  };
}

/** Rebuilds state from untrusted storage, dropping anything unusable. */
export function sanitizeState(input: unknown): ViewerState {
  const value = record(input);
  const settings = record(value.settings);
  const players: ViewerPlayer[] = [];

  (Array.isArray(value.players) ? value.players : []).forEach((candidate, index) => {
    const player = sanitizePlayer(candidate, index);

    if (player && !players.some(({ id, channel }) => id === player.id || channel === player.channel)) {
      players.push(player);
    }
  });

  const resolve = (id: unknown) => players.find((player) => player.id === id)?.id ?? null;
  const firstId = players[0]?.id ?? null;
  const defaultChatPlayerId = resolve(value.defaultChatPlayerId);
  const { layoutMode, stackOrder } = settings;

  return {
    players,
    canvas: sanitizeSize(value.canvas),
    selectedPlayerId: resolve(value.selectedPlayerId) ?? firstId,
    chatPlayerId: defaultChatPlayerId ?? resolve(value.chatPlayerId) ?? firstId,
    defaultChatPlayerId,
    settings: {
      layoutMode:
        layoutMode === "grid" || layoutMode === "focus" || layoutMode === "free"
          ? layoutMode
          : DEFAULT_SETTINGS.layoutMode,
      snapToGrid: boolean(settings.snapToGrid, DEFAULT_SETTINGS.snapToGrid),
      gridSize: clamp(
        Math.round(finite(settings.gridSize, DEFAULT_SETTINGS.gridSize)),
        GRID_SIZE_RANGE.min,
        GRID_SIZE_RANGE.max,
      ),
      showGrid: boolean(settings.showGrid, DEFAULT_SETTINGS.showGrid),
      stackOrder: stackOrder === "first-on-top" ? "first-on-top" : DEFAULT_SETTINGS.stackOrder,
      chatFollowsSelection: boolean(
        settings.chatFollowsSelection,
        DEFAULT_SETTINGS.chatFollowsSelection,
      ),
      sidebarOpen: boolean(settings.sidebarOpen, DEFAULT_SETTINGS.sidebarOpen),
    },
  };
}
