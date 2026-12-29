import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { arrangeState, createDefaultState, sanitizeState, viewerReducer } from "@/lib/viewer-state";
import {
  LEGACY_STORAGE_KEY,
  loadViewerState,
  saveViewerState,
  STORAGE_KEY,
} from "@/lib/viewer-storage";
import type { ViewerAction } from "@/lib/viewer-state";
import type { ViewerState } from "@/types/viewer";

function run(actions: ViewerAction[], state = createDefaultState()) {
  return actions.reduce(viewerReducer, state);
}

const add = (...channels: string[]): ViewerAction => ({ type: "add-players", channels });
const mutedChannels = (state: ViewerState) =>
  state.players.filter((player) => player.preferences.muted).map((player) => player.channel);

describe("viewerReducer", () => {
  it("adds each channel once and selects the first", () => {
    const state = run([add("one", "two"), add("two", "three")]);
    expect(state.players.map((player) => player.channel)).toEqual(["one", "two", "three"]);
    expect(state).toMatchObject({ selectedPlayerId: "one", chatPlayerId: "one" });
  });

  it("moves on to a neighbour when the selected stream is removed", () => {
    const state = run([add("one", "two", "three"), { type: "remove-player", playerId: "one" }]);
    expect(state).toMatchObject({ selectedPlayerId: "two", chatPlayerId: "two" });
    const empty = run(
      ["two", "three"].map((playerId) => ({ type: "remove-player", playerId })),
      state,
    );
    expect(empty).toMatchObject({ players: [], selectedPlayerId: null, chatPlayerId: null });
  });

  it("solo leaves one stream audible", () => {
    const state = run([add("one", "two", "three"), { type: "solo-player", playerId: "two" }]);
    expect(mutedChannels(state)).toEqual(["one", "three"]);
  });

  it("switches chat with the selection only when asked to", () => {
    const base = run([add("one", "two")]);
    const select: ViewerAction = { type: "select-player", playerId: "two" };
    expect(run([select], base).chatPlayerId).toBe("one");
    expect(
      run([{ type: "update-settings", settings: { chatFollowsSelection: true } }, select], base)
        .chatPlayerId,
    ).toBe("two");
  });

  it("can go back to opening the last chat used", () => {
    const state = run([
      add("one"),
      { type: "set-default-chat", playerId: "one" },
      { type: "set-default-chat", playerId: null },
    ]);
    expect(state.defaultChatPlayerId).toBeNull();
  });

  it("returns to the same Free layout after any amount of window resizing", () => {
    const home = { width: 1600, height: 900 };
    const state = run([
      { type: "adopt-canvas", canvas: home },
      add("one", "two", "three"),
      { type: "update-settings", settings: { layoutMode: "free" } },
      {
        type: "place-player",
        playerId: "two",
        rect: { x: 700, y: 500, width: 640, height: 360 },
        canvas: home,
      },
    ]);
    const before = arrangeState(state, home);
    arrangeState(state, { width: 900, height: 500 });
    expect(arrangeState(state, home)).toEqual(before);
  });

  it("only scrolls when the layout does not fit", () => {
    for (const layoutMode of ["grid", "focus", "free"] as const) {
      const state = run([
        { type: "adopt-canvas", canvas: { width: 1320, height: 858 } },
        add("one", "two", "three"),
        { type: "update-settings", settings: { layoutMode } },
      ]);
      expect(arrangeState(state, { width: 1320, height: 858 }).overflows).toBe(false);
      expect(arrangeState(state, { width: 360, height: 640 }).overflows).toBe(true);
    }
  });

  it("saves every window against the canvas a move happened on", () => {
    const small = { width: 1000, height: 640 };
    const state = run([
      { type: "adopt-canvas", canvas: { width: 1600, height: 900 } },
      add("one", "two"),
      { type: "update-settings", settings: { layoutMode: "free" } },
    ]);
    const shown = arrangeState(state, small).rects;
    const moved = run(
      [{ type: "place-player", playerId: "one", rect: { ...shown.one, y: 60 }, canvas: small }],
      state,
    );
    expect(arrangeState(moved, small).rects).toEqual({ one: { ...shown.one, y: 60 }, two: shown.two });
  });
});

describe("sanitizeState", () => {
  it.each([null, 5, "x", [], {}, { players: "x", settings: 3 }])("survives %j", (input) => {
    expect(sanitizeState(input)).toEqual(createDefaultState());
  });

  it("replaces unusable numbers and drops unusable or repeated players", () => {
    const state = sanitizeState({
      players: [
        { id: "a", channel: "one", rect: { x: "junk", y: null, width: Number.NaN } },
        { id: "a", channel: "two" },
        { id: "c", channel: "ONE" },
        { id: "d", channel: "bad/../name" },
        null,
      ],
      settings: { gridSize: 9999, layoutMode: "sideways" },
    });
    expect(state.players).toHaveLength(1);
    expect(state.players[0].rect).toEqual({ x: 32, y: 32, width: 480, height: 304 });
    expect(state.settings).toMatchObject({ gridSize: 96, layoutMode: "grid" });
  });

  it("round-trips a real workspace", () => {
    const state = run([
      { type: "adopt-canvas", canvas: { width: 1600, height: 900 } },
      add("one", "two"),
      { type: "set-preferences", playerId: "two", preferences: { volume: 0.4, quality: "480p30" } },
      { type: "update-settings", settings: { layoutMode: "focus", sidebarOpen: false } },
    ]);
    expect(sanitizeState(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });
});

describe("storage", () => {
  const items = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };

  beforeEach(() => {
    items.clear();
    vi.stubGlobal("window", { localStorage });
  });
  afterEach(() => vi.unstubAllGlobals());

  const legacy = JSON.stringify({
    version: 1,
    state: {
      players: [
        {
          id: "stream-b",
          channel: "second",
          layout: { x: 10, y: 20, width: 500, height: 320, zIndex: 2 },
          preferences: { muted: true, volume: 0.3, paused: true, hidden: false, quality: "auto" },
        },
        { id: "stream-a", channel: "first", layout: { x: 1, y: 2, width: 480, height: 300, zIndex: 1 } },
      ],
      selectedPlayerId: "stream-b",
      selectedChatPlayerId: "stream-b",
      defaultChatPlayerId: "stream-a",
      settings: { snapToGrid: true, gridSize: 30, showGrid: false, streamStackOrder: "top-above-bottom" },
    },
  });

  it("migrates a v1 workspace and leaves the original in place", () => {
    items.set(LEGACY_STORAGE_KEY, legacy);
    const state = loadViewerState();

    expect(state.players.map((player) => player.channel)).toEqual(["first", "second"]);
    expect(state.players[1]).toMatchObject({
      rect: { x: 10, y: 20, width: 500, height: 320 },
      preferences: { muted: true, volume: 0.3, paused: false },
    });
    expect(state).toMatchObject({
      selectedPlayerId: "stream-b",
      chatPlayerId: "stream-b",
      settings: { layoutMode: "free", snapToGrid: true, gridSize: 30, showGrid: false, stackOrder: "first-on-top" },
    });

    saveViewerState(state);
    expect(items.get(LEGACY_STORAGE_KEY)).toBe(legacy);
    expect(loadViewerState()).toEqual(state);
  });

  it("prefers v2, and starts fresh from corrupt data", () => {
    items.set(LEGACY_STORAGE_KEY, legacy);
    items.set(STORAGE_KEY, JSON.stringify(run([add("newer")])));
    expect(loadViewerState().players[0].channel).toBe("newer");

    items.clear();
    items.set(STORAGE_KEY, "{not json");
    expect(loadViewerState()).toEqual(createDefaultState());
  });

  it("reports a refused save instead of throwing", () => {
    vi.stubGlobal("window", {
      localStorage: {
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      },
    });
    expect(saveViewerState(createDefaultState())).toBe(false);
  });
});
