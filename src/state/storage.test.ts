import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LayoutNode } from "../layout/types";
import { DEFAULT_STATE, reducer, type Action } from "./reducer";
import { loadState, restoreState, saveState, STORAGE_KEY, V1_STORAGE_KEY } from "./storage";
import type { AppState } from "./types";

const root: LayoutNode = {
  type: "split",
  direction: "row",
  ratios: [0.7, 0.3],
  children: [
    { type: "slot", id: "a" },
    { type: "slot", id: "b" },
  ],
};

const actions: Action[] = [
  { type: "add-streams", channels: ["aa", "bb", "cc"] },
  { type: "save-layout", layout: { id: "mine", name: "Mine", root } },
  { type: "set-preferences", channel: "bb", preferences: { muted: true, volume: 0.4, paused: true, quality: "480p30" } },
  { type: "set-off-canvas", channel: "aa", offCanvas: true },
  { type: "move-stream", channel: "cc", to: 0 },
  { type: "toggle-focus", channel: "bb" },
  { type: "open-chat", channel: "cc" },
  { type: "set-sidebar-open", open: false },
];
const full: AppState = actions.reduce(reducer, DEFAULT_STATE);

const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saving and loading", () => {
  it("brings back everything, including the focus", () => {
    expect(full.focusedChannel).toBe("bb");
    expect(saveState(full)).toBe(true);
    expect(loadState()).toEqual(full);
    expect([...stored.keys()]).toEqual([STORAGE_KEY]);
  });

  it("starts empty without saved data, or when it is not JSON", () => {
    expect(loadState()).toEqual(DEFAULT_STATE);
    stored.set(STORAGE_KEY, "{oops");
    expect(loadState()).toEqual(DEFAULT_STATE);
  });

  it("reports when the browser refuses, and still loads", () => {
    const refuse = () => {
      throw new Error("Blocked");
    };
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse });
    expect(saveState(full)).toBe(false);
    expect(loadState()).toEqual(DEFAULT_STATE);
  });
});

describe("the import from v1", () => {
  // Made with v1's own reducer.
  const v1 = JSON.stringify({
    players: [
      { id: "mango", channel: "mango", rect: { x: 0, y: 0, width: 480, height: 304 }, preferences: { muted: false, volume: 0.35, paused: false, hidden: false, quality: "480p30" } },
      { id: "zebra", channel: "zebra", rect: { x: 0, y: 304, width: 480, height: 304 }, preferences: { muted: true, volume: 0.1, paused: true, hidden: false, quality: "" } },
      { id: "apple", channel: "apple", rect: { x: 480, y: 0, width: 480, height: 304 }, preferences: { muted: false, volume: 0.1, paused: false, hidden: true, quality: "" } },
    ],
    canvas: null,
    selectedPlayerId: "mango",
    chatPlayerId: "mango",
    defaultChatPlayerId: null,
    settings: { layoutMode: "grid", snapToGrid: false, gridSize: 24, showGrid: true, stackOrder: "last-on-top", chatFollowsSelection: false, sidebarOpen: true },
  });

  it("takes the streams in order, with their settings", () => {
    stored.set(V1_STORAGE_KEY, v1);
    const state = loadState();
    expect(state.streams).toEqual([
      { channel: "mango", offCanvas: false, muted: false, volume: 0.35, paused: false, quality: "480p30" },
      { channel: "zebra", offCanvas: false, muted: true, volume: 0.1, paused: false, quality: "" },
      { channel: "apple", offCanvas: true, muted: false, volume: 0.1, paused: false, quality: "" },
    ]);
    expect(state.layoutPicked).toBe(false);
    expect(state.chatChannel).toBe("mango");
  });

  it("happens once, and never changes v1's data", () => {
    stored.set(V1_STORAGE_KEY, v1);
    const first = loadState();
    expect(stored.get(V1_STORAGE_KEY)).toBe(v1);
    stored.set(V1_STORAGE_KEY, JSON.stringify({ players: [{ channel: "other" }] }));
    expect(loadState()).toEqual(first);
  });

  it("is skipped when this version has saved anything, even no streams", () => {
    stored.set(V1_STORAGE_KEY, v1);
    saveState(DEFAULT_STATE);
    expect(loadState()).toEqual(DEFAULT_STATE);
  });

  it.each(["{oops", "null", "[]", '{"players":[]}', '{"players":[null,{"channel":"a/b"}]}'])("starts empty from %s, and saves nothing", (data) => {
    stored.set(V1_STORAGE_KEY, data);
    expect(loadState()).toEqual(DEFAULT_STATE);
    expect([...stored.keys()]).toEqual([V1_STORAGE_KEY]);
  });
});

describe("restoreState", () => {
  it.each([null, undefined, 3, "text", [], { streams: "aa", layouts: {} }])("turns %j into an empty state", (input) => {
    expect(restoreState(input)).toEqual(DEFAULT_STATE);
  });

  it("drops channels that are not plain names, and repeats", () => {
    const channels = ["aa", "AA", "a", "a/b", "x?parent=evil", "a".repeat(26), "aa\n", 7, null, "bb", "aa"];
    const { streams } = restoreState({ streams: [...channels.map((channel) => ({ channel })), null, "cc"] });
    expect(streams.map(({ channel }) => channel)).toEqual(["aa", "bb"]);
  });

  it("replaces bad settings with the defaults, one by one", () => {
    const saved = { channel: "aa", offCanvas: "yes", muted: true, volume: 3, paused: 1, quality: null, extra: "x" };
    expect(restoreState({ streams: [saved] }).streams).toEqual([
      { channel: "aa", offCanvas: false, muted: true, volume: 0.1, paused: false, quality: "" },
    ]);
  });

  it("drops references to streams and layouts that are gone", () => {
    const state = restoreState({ ...full, activeLayoutId: "gone", focusedChannel: "zz", chatChannel: "zz" });
    expect(state).toMatchObject({
      activeLayoutId: "built-in-side-by-side",
      layoutPicked: false,
      focusedChannel: null,
      chatChannel: "cc",
    });
  });

  it("ends a focus on a stream that has no slot", () => {
    expect(restoreState({ ...full, focusedChannel: "aa" }).focusedChannel).toBeNull();
  });

  it("names a layout that lost its name", () => {
    expect(restoreState({ layouts: [{ id: "x", name: " ", root }] }).layouts).toEqual([{ id: "x", name: "Untitled", root }]);
  });

  const [a, b] = root.children;
  it.each([
    ["no id", { name: "x", root }],
    ["a built-in id", { id: "built-in-single", name: "x", root }],
    ["no root", { id: "x", name: "x" }],
    ["an unknown node type", { id: "x", root: { ...root, type: "grid" } }],
    ["an unknown direction", { id: "x", root: { ...root, direction: "diagonal" } }],
    ["one child", { id: "x", root: { ...root, ratios: [1], children: [a] } }],
    ["a bad child", { id: "x", root: { ...root, ratios: [0.5, 0.25, 0.25], children: [a, b, null] } }],
    ["too few ratios", { id: "x", root: { ...root, ratios: [1] } }],
    ["a zero ratio", { id: "x", root: { ...root, ratios: [1, 0] } }],
    ["a ratio that is not a number", { id: "x", root: { ...root, ratios: [0.7, 0.3, "0"] } }],
    ["ratios that do not add up to 1", { id: "x", root: { ...root, ratios: [0.7, 0.7] } }],
    ["a repeated slot id", { id: "x", root: { ...root, children: [a, a] } }],
    ["a row directly in a row", { id: "x", root: { ...root, children: [{ type: "slot", id: "c" }, root] } }],
  ])("drops a layout with %s and keeps the others", (_, bad) => {
    const good = { id: "good", name: "Good", root };
    expect(restoreState({ layouts: [bad, good] }).layouts).toEqual([good]);
  });
});
