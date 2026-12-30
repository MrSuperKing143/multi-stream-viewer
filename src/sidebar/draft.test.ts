import { describe, expect, it } from "vitest";

import { builtInLayouts } from "../layout/built-in";
import type { Layout, LayoutNode } from "../layout/types";
import { DEFAULT_STATE, reducer } from "../state/reducer";
import { copyLayout, describeFit, startDraft } from "./draft";

const root: LayoutNode = {
  type: "split",
  direction: "row",
  ratios: [0.8, 0.2],
  children: [
    { type: "slot", id: "a" },
    { type: "slot", id: "b" },
  ],
};
const mine: Layout = { id: "mine", name: "Mine", root };

describe("startDraft", () => {
  it("copies a built-in layout, and leaves it alone", () => {
    const state = reducer(DEFAULT_STATE, { type: "pick-layout", layoutId: "built-in-1-2" });
    const { layout, copyOf } = startDraft(state);
    expect(copyOf).toBe("1 + 2");
    expect(layout.name).toBe("1 + 2 copy");
    expect(builtInLayouts.some(({ id }) => id === layout.id)).toBe(false);
    expect(reducer(state, { type: "save-layout", layout }).layouts).toEqual([layout]);
  });

  it("edits the user's own layout itself", () => {
    const state = reducer(DEFAULT_STATE, { type: "save-layout", layout: mine });
    expect(startDraft(state)).toEqual({ layout: mine, copyOf: null });
  });
});

it("numbers copies whose name is taken", () => {
  const named = (name: string) => ({ ...mine, name });
  expect(copyLayout(mine, [mine]).layout.name).toBe("Mine copy");
  expect(copyLayout(mine, [mine, named("Mine copy")]).layout.name).toBe("Mine copy 2");
  expect(copyLayout(named("Mine copy 2"), [named("Mine copy"), named("Mine copy 2")]).layout.name).toBe("Mine copy 3");
  expect(copyLayout(mine, []).layout.id).not.toBe("mine");
});

describe("describeFit", () => {
  const fit = (width: number, height: number) => describeFit(root, { size: { width, height }, scrollbar: 10 });

  it("says nothing when the canvas shows the layout as drawn", () => {
    expect(fit(2100, 900)).toBeNull();
    for (const { name, root: builtIn } of builtInLayouts) {
      expect(describeFit(builtIn, { size: { width: 1900, height: 1000 }, scrollbar: 10 }), name).toBeNull();
    }
  });

  it("warns about scrolling, and about slots that are enlarged", () => {
    expect(fit(700, 900)).toBe("This layout needs 804 × 300 pixels. The canvas is 700 × 900 now, so it will scroll.");
    expect(fit(1500, 900)).toContain("larger than they look");
  });
});
