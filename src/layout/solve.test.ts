import { describe, expect, it } from "vitest";

import { builtInLayouts } from "./built-in";
import { removeSlot, slotIds, splitSlot } from "./edit";
import { MIN_SLOT, solveLayout, type SolvedLayout } from "./solve";
import type { Direction, LayoutNode } from "./types";

const GAP = 4;

const slot = (id: string): LayoutNode => ({ type: "slot", id });
const split = (direction: Direction, ratios: number[], ...children: LayoutNode[]): LayoutNode => ({
  type: "split",
  direction,
  ratios,
  children,
});

/** Slots that meet the minimum, do not overlap, and with their gaps have the layout's exact area. */
function expectSound({ slots, width, height }: SolvedLayout) {
  let area = 0;
  for (const a of slots) {
    expect([a.left, a.top, a.width, a.height].every(Number.isInteger)).toBe(true);
    expect(a.width).toBeGreaterThanOrEqual(MIN_SLOT.width);
    expect(a.height).toBeGreaterThanOrEqual(MIN_SLOT.height);
    expect(a.left).toBeGreaterThanOrEqual(0);
    expect(a.top).toBeGreaterThanOrEqual(0);
    expect(a.left + a.width).toBeLessThanOrEqual(width);
    expect(a.top + a.height).toBeLessThanOrEqual(height);
    area += (a.width + GAP) * (a.height + GAP);
    for (const b of slots) {
      if (a === b) continue;
      const apart =
        a.left + a.width + GAP <= b.left ||
        b.left + b.width + GAP <= a.left ||
        a.top + a.height + GAP <= b.top ||
        b.top + b.height + GAP <= a.top;
      expect(apart, `${a.id} and ${b.id} are apart`).toBe(true);
    }
  }
  expect(area).toBe((width + GAP) * (height + GAP));
}

describe("solveLayout", () => {
  it("fills the canvas with a single slot", () => {
    expect(solveLayout(slot("a"), { width: 1570, height: 900 }, GAP)).toEqual({
      slots: [{ id: "a", left: 0, top: 0, width: 1570, height: 900 }],
      width: 1570,
      height: 900,
      overflowsX: false,
      overflowsY: false,
    });
  });

  it("shares nested splits by their ratios, with gaps between slots", () => {
    const root = split("row", [2 / 3, 1 / 3], slot("a"), split("column", [0.5, 0.5], slot("b"), slot("c")));
    expect(solveLayout(root, { width: 1504, height: 904 }, GAP).slots).toEqual([
      { id: "a", left: 0, top: 0, width: 1000, height: 904 },
      { id: "b", left: 1004, top: 0, width: 500, height: 450 },
      { id: "c", left: 1004, top: 454, width: 500, height: 450 },
    ]);
  });

  it("holds a child at its minimum and shares the rest again", () => {
    // By ratio alone: 140, 560 and 700 px. Holding a leaves 1000 px to share 4 to 5.
    const root = split("row", [0.1, 0.4, 0.5], slot("a"), slot("b"), slot("c"));
    const { slots } = solveLayout(root, { width: 1408, height: 600 }, GAP);
    expect(slots.map(({ width }) => width)).toEqual([400, 444, 556]);
  });

  it("holds a child that only falls under its minimum once another is held", () => {
    // By ratio alone b gets 420 px. Holding a leaves 1000 px, of which b would get only 333.
    const root = split("row", [0.1, 0.3, 0.6], slot("a"), slot("b"), slot("c"));
    const { slots } = solveLayout(root, { width: 1408, height: 600 }, GAP);
    expect(slots.map(({ width }) => width)).toEqual([400, 400, 600]);
  });

  it("counts every slot of a nested split towards its minimum", () => {
    const root = split("row", [0.5, 0.5], slot("a"), split("column", [0.5, 0.5], split("row", [0.5, 0.5], slot("b"), slot("c")), slot("d")));
    const { slots } = solveLayout(root, { width: 1300, height: 700 }, GAP);
    expect(slots.map(({ width }) => width)).toEqual([492, 400, 400, 804]);
  });

  it("fits four slots across in 1612 px and no less", () => {
    const root = split("row", [0.25, 0.25, 0.25, 0.25], slot("a"), slot("b"), slot("c"), slot("d"));
    expect(solveLayout(root, { width: 1612, height: 300 }, GAP)).toMatchObject({ overflowsX: false, overflowsY: false });
    expect(solveLayout(root, { width: 1611, height: 300 }, GAP)).toMatchObject({ width: 1612, overflowsX: true, overflowsY: false });
  });

  it("overflows in one direction without stretching the other", () => {
    const root = split("column", [0.5, 0.5], slot("a"), slot("b"));
    expect(solveLayout(root, { width: 900, height: 500 }, GAP)).toMatchObject({
      width: 900,
      height: 604,
      overflowsX: false,
      overflowsY: true,
    });
  });

  it("rounds edges, so three columns fill a width that does not divide by three", () => {
    const root = split("row", [1 / 3, 1 / 3, 1 / 3], slot("a"), slot("b"), slot("c"));
    const { slots } = solveLayout(root, { width: 1507, height: 600 }, GAP);
    expect(slots.map(({ left, width }) => [left, width])).toEqual([
      [0, 500],
      [504, 499],
      [1007, 500],
    ]);
  });

  it("treats a part of a pixel as missing, so a fractional canvas never overflows by rounding up", () => {
    expect(solveLayout(slot("a"), { width: 900.7, height: 600.9 }, GAP)).toMatchObject({ width: 900, height: 600 });
  });

  it.each(builtInLayouts)("keeps $name sound at any canvas size", ({ root }) => {
    for (let width = 1; width < 2600; width += 97) {
      for (const height of [1, 333, 640, 907, 908, 1079, 1440]) {
        expectSound(solveLayout(root, { width, height }, GAP));
      }
    }
  });

  it("keeps any edited layout sound", () => {
    // A small seeded generator, so a failure repeats.
    let seed = 1;
    const random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };

    for (let run = 0; run < 150; run++) {
      let root = slot("s0");
      for (let step = 1; step <= 12; step++) {
        const ids = slotIds(root);
        const id = ids[Math.floor(random() * ids.length)] ?? "";
        root = random() < 0.3 ? removeSlot(root, id) : splitSlot(root, id, random() < 0.5 ? "row" : "column", `s${step}`);
        const canvas = { width: 300 + random() * 3000, height: 200 + random() * 1800 };
        const solved = solveLayout(root, canvas, GAP);
        expect(solved.slots.map((rect) => rect.id)).toEqual(slotIds(root));
        expectSound(solved);
      }
    }
  });
});
