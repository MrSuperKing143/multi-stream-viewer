import type { LayoutNode, SplitNode } from "./types";

/** Twitch's smallest allowed player. */
export const MIN_SLOT = { width: 400, height: 300 };

export interface Size {
  width: number;
  height: number;
}

export interface SlotRect extends Size {
  id: string;
  left: number;
  top: number;
}

export interface SolvedLayout extends Size {
  /** In slot order. */
  slots: SlotRect[];
  /** The layout is wider than the canvas, so the canvas has to scroll. */
  overflowsX: boolean;
  overflowsY: boolean;
}

/** Works out a whole-pixel rectangle for every slot. `gap` must be a whole number. */
export function solveLayout(root: LayoutNode, canvas: Size, gap: number): SolvedLayout {
  const min = minimumSize(root, gap);
  const canvasWidth = Math.floor(canvas.width);
  const canvasHeight = Math.floor(canvas.height);
  const width = Math.max(canvasWidth, min.width);
  const height = Math.max(canvasHeight, min.height);

  const slots: SlotRect[] = [];
  place(root, { left: 0, top: 0, width, height }, gap, slots);

  return { slots, width, height, overflowsX: width > canvasWidth, overflowsY: height > canvasHeight };
}

export function minimumSize(node: LayoutNode, gap: number): Size {
  if (node.type === "slot") return MIN_SLOT;

  const sizes = node.children.map((child) => minimumSize(child, gap));
  const widths = sizes.map((size) => size.width);
  const heights = sizes.map((size) => size.height);
  const gaps = gap * (sizes.length - 1);

  return node.direction === "row"
    ? { width: sum(widths) + gaps, height: Math.max(...heights) }
    : { width: Math.max(...widths), height: sum(heights) + gaps };
}

function place(node: LayoutNode, rect: Omit<SlotRect, "id">, gap: number, slots: SlotRect[]): void {
  if (node.type === "slot") {
    slots.push({ id: node.id, ...rect });
    return;
  }

  const isRow = node.direction === "row";
  const sizes = shareLength(node, isRow ? rect.width : rect.height, gap);

  // Round the running total, not each size, so rounding never adds up to a hole or an overlap.
  let exactEnd = 0;
  let start = 0;
  node.children.forEach((child, index) => {
    exactEnd += sizes[index] ?? 0;
    const end = Math.round(exactEnd);
    const offset = start + gap * index;
    const childRect = isRow
      ? { ...rect, left: rect.left + offset, width: end - start }
      : { ...rect, top: rect.top + offset, height: end - start };
    place(child, childRect, gap, slots);
    start = end;
  });
}

/** Shares a split's length by its ratios, holding children at their minimum where needed. */
function shareLength(split: SplitNode, length: number, gap: number): number[] {
  const minimums = split.children.map((child) => {
    const min = minimumSize(child, gap);
    return split.direction === "row" ? min.width : min.height;
  });
  const available = length - gap * (minimums.length - 1);
  const held = minimums.map(() => false);

  // Holding one child leaves less for the others, which can push another one under its minimum.
  for (;;) {
    const free = available - sum(minimums.filter((_, index) => held[index]));
    const freeRatio = sum(split.ratios.filter((_, index) => !held[index]));
    const sizes = minimums.map((min, index) =>
      held[index] ? min : (free * (split.ratios[index] ?? 0)) / freeRatio,
    );

    const tooSmall = minimums.flatMap((min, index) => ((sizes[index] ?? 0) < min ? [index] : []));
    if (tooSmall.length === 0) return sizes;
    for (const index of tooSmall) held[index] = true;
  }
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
