import { describe, expect, it } from "vitest";

import type { Layout, LayoutNode } from "../layout/types";
import { DEFAULT_STATE, reducer, type Action } from "./reducer";
import { activeLayout, placeStreams } from "./slots";
import type { AppState } from "./types";

const slot = (id: string): LayoutNode => ({ type: "slot", id });

const layout = (id: string, root: LayoutNode): Layout => ({ id, name: id, root });

/** Four equal columns, so slot 1 is the largest. */
const columns = layout("columns", {
  type: "split",
  direction: "row",
  ratios: [0.25, 0.25, 0.25, 0.25],
  children: [slot("s1"), slot("s2"), slot("s3"), slot("s4")],
});

/** Three columns, of which the last is the largest. */
const largestLast = layout("largest-last", {
  type: "split",
  direction: "row",
  ratios: [0.25, 0.25, 0.5],
  children: [slot("s1"), slot("s2"), slot("s3")],
});

const run = (state: AppState, ...actions: Action[]) => actions.reduce(reducer, state);

const add = (...channels: string[]): Action => ({ type: "add-streams", channels });
const remove = (channel: string): Action => ({ type: "remove-stream", channel });
const move = (channel: string, to: number): Action => ({ type: "move-stream", channel, to });
const takeOff = (channel: string): Action => ({ type: "set-off-canvas", channel, offCanvas: true });
const putBack = (channel: string): Action => ({ type: "set-off-canvas", channel, offCanvas: false });
const focus = (channel: string): Action => ({ type: "toggle-focus", channel });
const pick = (layoutId: string): Action => ({ type: "pick-layout", layoutId });
const save = (saved: Layout): Action => ({ type: "save-layout", layout: saved });

const start = (saved: Layout, ...channels: string[]) => run(DEFAULT_STATE, save(saved), add(...channels));

const order = (state: AppState) => state.streams.map(({ channel }) => channel).join(" ");

/** The channel in each slot of the canvas, in slot order, with "-" for an empty one. */
function canvas(state: AppState): string {
  const { root } = activeLayout(state);
  const { canvas: shown } = placeStreams(state.streams, root, state.focusedChannel);
  const ids = root.type === "slot" ? [root] : root.children.flatMap((c) => (c.type === "slot" ? [c] : c.children));
  return ids
    .map((node) => [...shown].find(([, id]) => node.type === "slot" && id === node.id)?.[0] ?? "-")
    .join(" ");
}

/** What each row of the list says. */
function rows(state: AppState): string {
  const { placements } = placeStreams(state.streams, activeLayout(state).root, state.focusedChannel);
  return state.streams
    .map(({ channel }) => {
      const placement = placements.get(channel);
      return `${channel}:${placement?.type === "slot" ? placement.number : placement?.type}`;
    })
    .join(" ");
}

const stream = (state: AppState, channel: string) => state.streams.find((s) => s.channel === channel);

describe("slot rules", () => {
  it("adds a stream to the end of the list, in a slot if one is free", () => {
    let state = start(largestLast, "aa", "bb");
    expect(canvas(state)).toBe("aa bb -");
    state = run(state, add("cc"));
    expect(canvas(state)).toBe("aa bb cc");
    state = run(state, add("dd"));
    expect(canvas(state)).toBe("aa bb cc");
    expect(rows(state)).toBe("aa:1 bb:2 cc:3 dd:parked");
  });

  it("shifts the streams in between when a row is dragged, in the list and on the canvas", () => {
    const state = start(columns, "aa", "bb", "cc", "dd");
    const up = run(state, move("dd", 1));
    expect(order(up)).toBe("aa dd bb cc");
    expect(canvas(up)).toBe("aa dd bb cc");
    const down = run(state, move("aa", 2));
    expect(order(down)).toBe("bb cc aa dd");
    expect(canvas(down)).toBe("bb cc aa dd");
  });

  it("swaps a parked stream in when it is dragged above the last slot", () => {
    const state = run(start(largestLast, "aa", "bb", "cc", "dd"), move("dd", 0));
    expect(rows(state)).toBe("dd:1 aa:2 bb:3 cc:parked");
  });

  it("keeps a stream's place in the list when it is taken off, and moves later ones up", () => {
    const state = run(start(largestLast, "aa", "bb", "cc", "dd"), takeOff("bb"));
    expect(order(state)).toBe("aa bb cc dd");
    expect(rows(state)).toBe("aa:1 bb:off cc:2 dd:3");
    expect(canvas(state)).toBe("aa cc dd");
  });

  it("returns a stream to the same place when it is put back, and moves later ones down", () => {
    const state = start(largestLast, "aa", "bb", "cc", "dd");
    expect(run(state, takeOff("bb"), putBack("bb"))).toEqual(state);
  });

  it("keeps the list when the layout is switched or edited, and parks the extra streams", () => {
    const state = start(columns, "aa", "bb", "cc", "dd");
    const switched = run(state, pick("built-in-side-by-side"));
    expect(order(switched)).toBe("aa bb cc dd");
    expect(rows(switched)).toBe("aa:1 bb:2 cc:parked dd:parked");
    expect(rows(run(switched, pick("columns")))).toBe("aa:1 bb:2 cc:3 dd:4");

    const edited = run(state, save({ ...largestLast, id: "columns" }));
    expect(edited.layouts).toHaveLength(1);
    expect(rows(edited)).toBe("aa:1 bb:2 cc:3 dd:parked");
  });

  it("moves later streams up when one is removed", () => {
    const state = run(start(largestLast, "aa", "bb", "cc", "dd"), remove("aa"));
    expect(rows(state)).toBe("bb:1 cc:2 dd:3");
  });
});

describe("focus", () => {
  it("matches the example in the design", () => {
    const state = run(DEFAULT_STATE, add("one", "two", "three"), focus("three"));
    expect(activeLayout(state).name).toBe("1 + 2");
    expect(canvas(state)).toBe("three one two");
  });

  it("puts every stream back when it is turned off", () => {
    const state = start(columns, "aa", "bb", "cc", "dd");
    expect(run(state, focus("cc"), focus("cc"))).toEqual(state);
  });

  it("keeps the list order and the slot shown in each row", () => {
    const state = start(columns, "aa", "bb", "cc", "dd");
    const focused = run(state, focus("cc"));
    expect(order(focused)).toBe(order(state));
    expect(rows(focused)).toBe(rows(state));
  });

  it("shifts streams the other way when the largest slot comes later", () => {
    expect(canvas(run(start(largestLast, "aa", "bb", "cc"), focus("aa")))).toBe("bb cc aa");
  });

  it("moves into the largest slot even when it is empty", () => {
    expect(canvas(run(start(largestLast, "aa", "bb"), focus("aa")))).toBe("bb - aa");
  });

  it("starts again from the normal order when another stream is focused", () => {
    const state = run(start(columns, "aa", "bb", "cc", "dd"), focus("dd"), focus("bb"));
    expect(state.focusedChannel).toBe("bb");
    expect(canvas(state)).toBe("bb aa cc dd");
  });

  it("turns on without moving anything for a stream already in the largest slot", () => {
    const state = run(start(columns, "aa", "bb"), focus("aa"));
    expect(state.focusedChannel).toBe("aa");
    expect(canvas(state)).toBe("aa bb - -");
  });

  it("applies to the new layout's largest slot after a switch", () => {
    const state = run(start(columns, "aa", "bb", "cc"), focus("bb"), save(largestLast));
    expect(state.focusedChannel).toBe("bb");
    expect(canvas(state)).toBe("aa cc bb");
  });

  it("ends when the stream is removed, taken off or parked", () => {
    const state = run(start(columns, "aa", "bb", "cc"), focus("cc"));
    const ended: Record<string, AppState> = {
      removed: run(state, remove("cc")),
      "taken off": run(state, takeOff("cc")),
      "parked by a layout": run(state, pick("built-in-side-by-side")),
      "parked by a drag": run(state, save({ ...largestLast, id: "columns" }), add("dd"), move("cc", 3)),
    };
    for (const [reason, { focusedChannel }] of Object.entries(ended)) {
      expect(focusedChannel, reason).toBeNull();
    }
  });

  it("stays when a different stream is removed or taken off", () => {
    const state = run(start(columns, "aa", "bb", "cc"), focus("cc"), remove("aa"), takeOff("bb"));
    expect(state.focusedChannel).toBe("cc");
  });

  it("changes the normal order underneath when a row is dragged", () => {
    const state = run(start(columns, "aa", "bb", "cc", "dd"), focus("cc"), move("dd", 0));
    expect(rows(state)).toBe("dd:1 aa:2 bb:3 cc:4");
    expect(canvas(state)).toBe("cc dd aa bb");
    expect(canvas(run(state, focus("cc")))).toBe("dd aa bb cc");
  });

  it("does nothing for a stream without a slot, and keeps the focus that is on", () => {
    const state = run(start(largestLast, "aa", "bb", "cc", "dd", "ee"), takeOff("ee"), focus("bb"));
    expect(run(state, focus("dd"))).toBe(state);
    expect(run(state, focus("ee"))).toBe(state);
  });

  it("does not change sound or chat", () => {
    const state = start(columns, "aa", "bb");
    const focused = run(state, focus("bb"));
    expect(focused.streams).toBe(state.streams);
    expect(focused.chatChannel).toBe("aa");
  });
});

describe("layouts", () => {
  const name = (state: AppState) => activeLayout(state).name;

  it("follows the number of streams on the canvas until the user picks one", () => {
    let state = run(DEFAULT_STATE, add("aa", "bb", "cc"));
    expect(name(state)).toBe("1 + 2");
    state = run(state, takeOff("bb"));
    expect(name(state)).toBe("Side by side");
    state = run(state, putBack("bb"));
    expect(name(state)).toBe("1 + 2");
    state = run(state, remove("aa"), remove("bb"));
    expect(name(state)).toBe("Single");
  });

  it("stays on the picked layout", () => {
    const state = run(DEFAULT_STATE, add("aa", "bb"), pick("built-in-3x3"), add("cc"), remove("aa"));
    expect(name(state)).toBe("3 × 3");
  });

  it("follows the number of streams again when the user picks automatic", () => {
    let state = run(DEFAULT_STATE, add("aa", "bb"), pick("built-in-3x3"), { type: "pick-automatic-layout" });
    expect(name(state)).toBe("Side by side");
    state = run(state, add("cc"));
    expect(name(state)).toBe("1 + 2");
    expect(run(state, { type: "pick-automatic-layout" })).toBe(state);
  });

  it("goes back to choosing by itself when the layout in use is deleted", () => {
    const state = run(start(columns, "aa", "bb"), { type: "delete-layout", layoutId: "columns" });
    expect(state).toMatchObject({ layouts: [], layoutPicked: false });
    expect(name(state)).toBe("Side by side");
  });

  it("keeps the layout in use when another one is deleted", () => {
    const state = run(DEFAULT_STATE, save(columns), save(largestLast), { type: "delete-layout", layoutId: "columns" });
    expect(state).toMatchObject({ activeLayoutId: "largest-last", layoutPicked: true });
  });

  it("never replaces or deletes a built-in layout, or picks an unknown one", () => {
    expect(run(DEFAULT_STATE, save({ ...columns, id: "built-in-single" }))).toBe(DEFAULT_STATE);
    expect(run(DEFAULT_STATE, { type: "delete-layout", layoutId: "built-in-single" })).toBe(DEFAULT_STATE);
    expect(run(DEFAULT_STATE, pick("nope"))).toBe(DEFAULT_STATE);
  });
});

describe("streams", () => {
  it("starts new ones unmuted at 10% volume, and ignores ones already in the list", () => {
    const state = run(DEFAULT_STATE, add("aa", "aa"), add("aa", "bb"));
    expect(order(state)).toBe("aa bb");
    expect(stream(state, "bb")).toEqual({ channel: "bb", offCanvas: false, muted: false, volume: 0.1, paused: false, quality: "" });
  });

  it("keeps settings while a stream is off or parked", () => {
    const quiet: Action = { type: "set-preferences", channel: "bb", preferences: { muted: true, quality: "480p30" } };
    const state = run(start(columns, "aa", "bb"), quiet, takeOff("bb"), pick("built-in-single"), putBack("bb"));
    expect(stream(state, "bb")).toMatchObject({ muted: true, quality: "480p30" });
  });

  it("changes only the stream it is told to", () => {
    const state = start(columns, "aa", "bb");
    const next = run(state, { type: "set-preferences", channel: "bb", preferences: { paused: true } });
    expect(stream(next, "aa")).toBe(stream(state, "aa"));
    expect(stream(next, "bb")).toMatchObject({ paused: true });
  });

  it("returns the same state when nothing changes", () => {
    const state = start(columns, "aa", "bb");
    const unchanged: Action[] = [
      add("aa"),
      remove("zz"),
      move("aa", 0),
      move("aa", -1),
      putBack("aa"),
      { type: "set-preferences", channel: "aa", preferences: { muted: false } },
      { type: "solo", channel: "zz" },
      { type: "open-chat", channel: "zz" },
      { type: "open-chat", channel: "aa" },
      pick("columns"),
      { type: "set-sidebar-open", open: true },
    ];
    for (const action of unchanged) expect(run(state, action), action.type).toBe(state);
  });

  it("unmutes a stream when its volume moves, and keeps the volume from 0 to 1", () => {
    const state = run(start(columns, "aa"), { type: "set-preferences", channel: "aa", preferences: { muted: true } });
    expect(stream(run(state, { type: "set-volume", channel: "aa", volume: 0.5 }), "aa")).toMatchObject({ muted: false, volume: 0.5 });
    expect(stream(run(state, { type: "set-volume", channel: "aa", volume: 7 }), "aa")).toMatchObject({ volume: 1 });
  });

  it("solos one stream, and mutes or pauses all of them", () => {
    const muted = (state: AppState) => state.streams.map((s) => s.muted);
    let state = run(start(columns, "aa", "bb", "cc"), { type: "solo", channel: "bb" });
    expect(muted(state)).toEqual([true, false, true]);
    state = run(state, { type: "set-all-preferences", preferences: { muted: true, paused: true } });
    expect(muted(state)).toEqual([true, true, true]);
    expect(state.streams.every((s) => s.paused)).toBe(true);
  });
});

describe("chat", () => {
  it("opens for the first stream added, and not for later ones", () => {
    expect(run(DEFAULT_STATE, add("aa"), add("bb")).chatChannel).toBe("aa");
  });

  it("switches to the next stream when the open one is removed", () => {
    const state = run(start(columns, "aa", "bb", "cc"), { type: "open-chat", channel: "bb" });
    expect(run(state, remove("bb")).chatChannel).toBe("cc");
    expect(run(state, remove("aa")).chatChannel).toBe("bb");
    expect(run(state, remove("bb"), remove("cc")).chatChannel).toBe("aa");
    expect(run(state, remove("bb"), remove("cc"), remove("aa")).chatChannel).toBeNull();
  });

  it("cycles in list order, around both ends", () => {
    const next: Action = { type: "cycle-chat", direction: 1 };
    const previous: Action = { type: "cycle-chat", direction: -1 };
    const state = start(columns, "aa", "bb", "cc");
    expect(run(state, next).chatChannel).toBe("bb");
    expect(run(state, previous).chatChannel).toBe("cc");
    expect(run(state, previous, next).chatChannel).toBe("aa");
    expect(run(DEFAULT_STATE, next)).toBe(DEFAULT_STATE);
  });
});
