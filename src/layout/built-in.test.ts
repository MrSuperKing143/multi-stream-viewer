import { describe, expect, it } from "vitest";

import { automaticLayout, builtInLayouts } from "./built-in";
import { slotIds } from "./edit";
import { solveLayout } from "./solve";

describe("built-in layouts", () => {
  it("offers these names and slot counts, in this order", () => {
    expect(builtInLayouts.map(({ name, root }) => [name, slotIds(root).length])).toEqual([
      ["Single", 1],
      ["Side by side", 2],
      ["1 + 2", 3],
      ["2 × 2", 4],
      ["1 + 3", 4],
      ["3 × 2", 6],
      ["3 × 3", 9],
    ]);
  });

  it("gives every layout, and every slot in it, its own id", () => {
    expect(new Set(builtInLayouts.map(({ id }) => id)).size).toBe(builtInLayouts.length);
    for (const { root } of builtInLayouts) {
      expect(new Set(slotIds(root)).size).toBe(slotIds(root).length);
    }
  });

  // [left, top, width, height] of each slot on a canvas without gaps.
  it.each([
    ["1 + 2", [[0, 0, 1200, 1200], [1200, 0, 600, 600], [1200, 600, 600, 600]]],
    ["2 × 2", [[0, 0, 900, 600], [900, 0, 900, 600], [0, 600, 900, 600], [900, 600, 900, 600]]],
    ["1 + 3", [[0, 0, 1800, 800], [0, 800, 600, 400], [600, 800, 600, 400], [1200, 800, 600, 400]]],
    [
      "3 × 2",
      [[0, 0, 600, 600], [600, 0, 600, 600], [1200, 0, 600, 600], [0, 600, 600, 600], [600, 600, 600, 600], [1200, 600, 600, 600]],
    ],
  ])("gives %s the right shape and slot order", (name, expected) => {
    const layout = builtInLayouts.find((candidate) => candidate.name === name);
    if (!layout) throw new Error(`No layout named ${name}`);
    const { slots } = solveLayout(layout.root, { width: 1800, height: 1200 }, 0);
    expect(slots.map(({ left, top, width, height }) => [left, top, width, height])).toEqual(expected);
  });
});

describe("automaticLayout", () => {
  it.each([
    [0, "Single"],
    [1, "Single"],
    [2, "Side by side"],
    [3, "1 + 2"],
    [4, "2 × 2"],
    [5, "3 × 2"],
    [6, "3 × 2"],
    [7, "3 × 3"],
    [9, "3 × 3"],
    [12, "3 × 3"],
  ])("picks a layout for %i streams: %s", (count, name) => {
    expect(automaticLayout(count).name).toBe(name);
  });
});
