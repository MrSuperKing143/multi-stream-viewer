import { describe, expect, it } from "vitest";

import { builtInLayouts } from "../layout/built-in";
import { makeEqual, splitSlot } from "../layout/edit";
import type { LayoutNode } from "../layout/types";
import { largestSlotIndex } from "./slots";

describe("largestSlotIndex", () => {
  it("is slot 1 in every built-in layout", () => {
    for (const { name, root } of builtInLayouts) expect(largestSlotIndex(root), name).toBe(0);
  });

  it("multiplies the shares of nested splits", () => {
    // Slot 1 has 40%. Slot 2 has 90% of the other 60%, which is more.
    const root: LayoutNode = {
      type: "split",
      direction: "row",
      ratios: [0.4, 0.6],
      children: [
        { type: "slot", id: "a" },
        {
          type: "split",
          direction: "column",
          ratios: [0.9, 0.1],
          children: [
            { type: "slot", id: "b" },
            { type: "slot", id: "c" },
          ],
        },
      ],
    };
    expect(largestSlotIndex(root)).toBe(1);
  });

  it("gives a tie to the lowest slot number, despite rounding in the ratios", () => {
    const nested = (ratios: number[]): LayoutNode => ({
      type: "split",
      direction: "row",
      ratios,
      children: ratios.map((_, index) => ({ type: "slot", id: String(index) })),
    });
    expect(0.1 + 0.2).toBeGreaterThan(0.3);
    expect(largestSlotIndex(nested([0.3, 0.1 + 0.2, 0.4 - 1e-12 - 0.1, 0.1]))).toBe(0);

    let root: LayoutNode = { type: "slot", id: "a" };
    root = splitSlot(root, "a", "row", "b");
    root = makeEqual(splitSlot(root, "b", "row", "c"), []);
    expect(largestSlotIndex(root)).toBe(0);
  });
});
