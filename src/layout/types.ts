export type Direction = "row" | "column";

export interface SlotNode {
  type: "slot";
  id: string;
}

export interface SplitNode {
  type: "split";
  direction: Direction;
  /** One per child, adding up to 1. */
  ratios: number[];
  /** Two or more, and never a split of the same direction. */
  children: LayoutNode[];
}

export type LayoutNode = SlotNode | SplitNode;

export interface Layout {
  id: string;
  name: string;
  root: LayoutNode;
}
