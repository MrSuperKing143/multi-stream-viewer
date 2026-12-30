import { solveLayout, type Size, type SolvedLayout } from "./solve";
import type { LayoutNode } from "./types";

/** Pixels between two slots on the canvas. */
export const SLOT_GAP = 4;

/** The canvas as the browser shows it, scrollbars included, and how wide a scrollbar is. */
export interface Measured {
  size: Size;
  scrollbar: number;
}

export interface FittedLayout {
  solved: SolvedLayout;
  scrollsX: boolean;
  scrollsY: boolean;
}

/**
 * Solves a layout for a canvas measured with its scrollbars, and decides which scrollbars it needs.
 * Deciding here, and not in the browser, stops scrollbars and layout from triggering each other.
 */
export function fitLayout(
  root: LayoutNode,
  canvas: Size,
  gap: number,
  scrollbar: number,
): FittedLayout {
  let scrollsX = false;
  let scrollsY = false;

  // One scrollbar takes space that can make the other one necessary, so this can take three rounds.
  for (;;) {
    const inside = {
      width: canvas.width - (scrollsY ? scrollbar : 0),
      height: canvas.height - (scrollsX ? scrollbar : 0),
    };
    const solved = solveLayout(root, inside, gap);
    if (solved.overflowsX === scrollsX && solved.overflowsY === scrollsY) {
      return { solved, scrollsX, scrollsY };
    }
    scrollsX ||= solved.overflowsX;
    scrollsY ||= solved.overflowsY;
  }
}
