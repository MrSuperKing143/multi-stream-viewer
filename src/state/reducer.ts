import { automaticLayout, builtInLayouts } from "../layout/built-in";
import type { Layout } from "../layout/types";
import { activeLayout, automaticLayoutFor, findLayout, placeStreams } from "./slots";
import type { AppState, Preferences, Stream } from "./types";

export const DEFAULT_PREFERENCES: Preferences = {
  muted: false,
  volume: 0.1,
  paused: false,
  quality: "",
};

export const DEFAULT_STATE: AppState = {
  streams: [],
  focusedChannel: null,
  layouts: [],
  activeLayoutId: automaticLayout(0).id,
  layoutPicked: false,
  chatChannel: null,
  sidebarOpen: true,
};

export type Action =
  | { type: "add-streams"; channels: string[] }
  | { type: "remove-stream"; channel: string }
  /** `to` is the stream's new index in the list. */
  | { type: "move-stream"; channel: string; to: number }
  | { type: "set-off-canvas"; channel: string; offCanvas: boolean }
  | { type: "toggle-focus"; channel: string }
  | { type: "set-preferences"; channel: string; preferences: Partial<Preferences> }
  | { type: "set-all-preferences"; preferences: Partial<Preferences> }
  /** The volume slider moved, which also unmutes. */
  | { type: "set-volume"; channel: string; volume: number }
  /** Unmutes one stream and mutes the rest. */
  | { type: "solo"; channel: string }
  | { type: "pick-layout"; layoutId: string }
  /** Goes back to following the number of streams. */
  | { type: "pick-automatic-layout" }
  /** Adds or replaces one of the user's layouts, and picks it. */
  | { type: "save-layout"; layout: Layout }
  | { type: "delete-layout"; layoutId: string }
  | { type: "open-chat"; channel: string }
  | { type: "cycle-chat"; direction: -1 | 1 }
  | { type: "set-sidebar-open"; open: boolean };

/** Returns the same object when nothing changed. */
export function reducer(state: AppState, action: Action): AppState {
  const next = settle(apply(state, action));
  const changed = (Object.keys(next) as (keyof AppState)[]).some((key) => next[key] !== state[key]);
  return changed ? next : state;
}

function apply(state: AppState, action: Action): AppState {
  const { streams } = state;

  switch (action.type) {
    case "add-streams": {
      const known = new Set(streams.map(({ channel }) => channel));
      const added = [...new Set(action.channels)].filter((channel) => !known.has(channel));
      if (added.length === 0) return state;
      return {
        ...state,
        streams: [
          ...streams,
          ...added.map((channel) => ({ channel, offCanvas: false, ...DEFAULT_PREFERENCES })),
        ],
      };
    }

    case "remove-stream": {
      const index = streams.findIndex(({ channel }) => channel === action.channel);
      if (index < 0) return state;
      const left = streams.toSpliced(index, 1);
      const neighbour = left[index] ?? left[index - 1];
      return {
        ...state,
        streams: left,
        chatChannel:
          state.chatChannel === action.channel ? (neighbour?.channel ?? null) : state.chatChannel,
      };
    }

    case "move-stream": {
      const from = streams.findIndex(({ channel }) => channel === action.channel);
      const stream = streams[from];
      const to = Math.min(Math.max(action.to, 0), streams.length - 1);
      if (!stream || to === from) return state;
      return { ...state, streams: streams.toSpliced(from, 1).toSpliced(to, 0, stream) };
    }

    case "set-off-canvas":
      return updateStreams(state, (stream) =>
        stream.channel === action.channel ? { offCanvas: action.offCanvas } : {},
      );

    case "toggle-focus": {
      if (state.focusedChannel === action.channel) return { ...state, focusedChannel: null };
      return hasSlot(state, action.channel) ? { ...state, focusedChannel: action.channel } : state;
    }

    case "set-preferences":
      return updateStreams(state, (stream) =>
        stream.channel === action.channel ? action.preferences : {},
      );

    case "set-all-preferences":
      return updateStreams(state, () => action.preferences);

    case "set-volume":
      return updateStreams(state, (stream) =>
        stream.channel === action.channel ? { volume: action.volume, muted: false } : {},
      );

    case "solo":
      if (!streams.some(({ channel }) => channel === action.channel)) return state;
      return updateStreams(state, (stream) => ({ muted: stream.channel !== action.channel }));

    case "pick-layout":
      return findLayout(state.layouts, action.layoutId)
        ? { ...state, activeLayoutId: action.layoutId, layoutPicked: true }
        : state;

    case "pick-automatic-layout":
      return { ...state, layoutPicked: false };

    case "save-layout": {
      const { layout } = action;
      if (builtInLayouts.some(({ id }) => id === layout.id)) return state;
      const exists = state.layouts.some(({ id }) => id === layout.id);
      return {
        ...state,
        layouts: exists
          ? state.layouts.map((saved) => (saved.id === layout.id ? layout : saved))
          : [...state.layouts, layout],
        activeLayoutId: layout.id,
        layoutPicked: true,
      };
    }

    case "delete-layout": {
      const layouts = state.layouts.filter(({ id }) => id !== action.layoutId);
      return layouts.length === state.layouts.length ? state : { ...state, layouts };
    }

    case "open-chat":
      return streams.some(({ channel }) => channel === action.channel)
        ? { ...state, chatChannel: action.channel }
        : state;

    case "cycle-chat": {
      const index = streams.findIndex(({ channel }) => channel === state.chatChannel);
      const next = streams[(index + action.direction + streams.length) % streams.length];
      return next ? { ...state, chatChannel: next.channel } : state;
    }

    case "set-sidebar-open":
      return { ...state, sidebarOpen: action.open };
  }
}

/** Restores what must always hold, after a change or a load. */
export function settle(state: AppState): AppState {
  const next = { ...state };

  if (!findLayout(next.layouts, next.activeLayoutId)) next.layoutPicked = false;
  if (!next.layoutPicked) next.activeLayoutId = automaticLayoutFor(next.streams).id;

  // Checked after the layout, because a smaller layout can park the focused stream.
  if (next.focusedChannel !== null && !hasSlot(next, next.focusedChannel)) {
    next.focusedChannel = null;
  }

  if (!next.streams.some(({ channel }) => channel === next.chatChannel)) {
    next.chatChannel = next.streams[0]?.channel ?? null;
  }

  return next;
}

function hasSlot(state: AppState, channel: string): boolean {
  const { placements } = placeStreams(state.streams, activeLayout(state).root, null);
  return placements.get(channel)?.type === "slot";
}

/** Streams that do not change keep their identity, and so does the state if none do. */
function updateStreams(
  state: AppState,
  changesFor: (stream: Stream) => Partial<Omit<Stream, "channel">>,
): AppState {
  const streams = state.streams.map((stream) => {
    const next = { ...stream, ...changesFor(stream) };
    next.volume = Math.min(Math.max(next.volume, 0), 1);
    const changed = (Object.keys(next) as (keyof Stream)[]).some((key) => next[key] !== stream[key]);
    return changed ? next : stream;
  });
  return streams.some((stream, index) => stream !== state.streams[index])
    ? { ...state, streams }
    : state;
}
