import { describe, expect, it } from "vitest";

import { builtInLayouts } from "./built-in";
import { fitLayout } from "./fit";
import type { LayoutNode } from "./types";

// Two slots of at least 400 px next to each other, so at least 804 × 300.
const pair: LayoutNode = {
  type: "split",
  direction: "row",
  ratios: [0.5, 0.5],
  children: [
    { type: "slot", id: "a" },
    { type: "slot", id: "b" },
  ],
};

const fit = (width: number, height: number) => fitLayout(pair, { width, height }, 4, 11);

describe("fitLayout", () => {
  it("uses the whole canvas when the layout fits", () => {
    expect(fit(804, 300)).toMatchObject({ scrollsX: false, scrollsY: false, solved: { width: 804, height: 300 } });
  });

  it("leaves room for the scrollbar in the other direction", () => {
    expect(fit(900, 200)).toMatchObject({ scrollsX: false, scrollsY: true, solved: { width: 889, height: 300 } });
    expect(fit(500, 700)).toMatchObject({ scrollsX: true, scrollsY: false, solved: { width: 804, height: 689 } });
  });

  it("adds the second scrollbar when the first one takes the space that was left", () => {
    expect(fit(810, 200)).toMatchObject({ scrollsX: true, scrollsY: true, solved: { width: 804, height: 300 } });
  });

  it("always settles", () => {
    for (const { root } of builtInLayouts) {
      for (let width = 0; width < 2000; width += 7) {
        for (let height = 0; height < 1200; height += 97) fitLayout(root, { width, height }, 4, 11);
      }
    }
  });
});
