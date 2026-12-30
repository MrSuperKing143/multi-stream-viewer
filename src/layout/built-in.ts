import { slotIds } from "./edit";
import type { Direction, Layout, LayoutNode } from "./types";

function slot(number: number): LayoutNode {
  return { type: "slot", id: `slot-${number}` };
}

function split(direction: Direction, children: LayoutNode[], ratios?: number[]): LayoutNode {
  return {
    type: "split",
    direction,
    ratios: ratios ?? children.map(() => 1 / children.length),
    children,
  };
}

/** Rows of columns, so that slots are numbered across and then down. */
function grid(columns: number, rows: number): LayoutNode {
  return split(
    "column",
    Array.from({ length: rows }, (_, row) =>
      split(
        "row",
        Array.from({ length: columns }, (_, column) => slot(row * columns + column + 1)),
      ),
    ),
  );
}

const threeByThree: Layout = { id: "built-in-3x3", name: "3 × 3", root: grid(3, 3) };

/** In the order they are offered. The ids are saved in the browser, so never change them. */
export const builtInLayouts: readonly Layout[] = [
  { id: "built-in-single", name: "Single", root: slot(1) },
  { id: "built-in-side-by-side", name: "Side by side", root: split("row", [slot(1), slot(2)]) },
  {
    id: "built-in-1-2",
    name: "1 + 2",
    root: split("row", [slot(1), split("column", [slot(2), slot(3)])], [2 / 3, 1 / 3]),
  },
  { id: "built-in-2x2", name: "2 × 2", root: grid(2, 2) },
  {
    id: "built-in-1-3",
    name: "1 + 3",
    root: split("column", [slot(1), split("row", [slot(2), slot(3), slot(4)])], [2 / 3, 1 / 3]),
  },
  { id: "built-in-3x2", name: "3 × 2", root: grid(3, 2) },
  threeByThree,
];

/** The layout to use until the user picks one: the first with enough slots, or else the largest. */
export function automaticLayout(streamCount: number): Layout {
  return builtInLayouts.find(({ root }) => slotIds(root).length >= streamCount) ?? threeByThree;
}
