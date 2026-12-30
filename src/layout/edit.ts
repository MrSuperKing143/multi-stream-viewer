import type { Direction, LayoutNode, SplitNode } from "./types";

/** The smallest share a divider can leave on either side. */
export const MIN_RATIO = 0.05;

/** Where a split sits in the tree: the child index to follow at each level. The root is `[]`. */
export type SplitPath = number[];

/** Slot ids in slot order, so the first one is slot 1. */
export function slotIds(node: LayoutNode): string[] {
  return node.type === "slot" ? [node.id] : node.children.flatMap(slotIds);
}

/** Gives the second half of a slot to a new slot, to its right (`row`) or below it (`column`). */
export function splitSlot(
  node: LayoutNode,
  slotId: string,
  direction: Direction,
  newSlotId: string,
): LayoutNode {
  const newSlot: LayoutNode = { type: "slot", id: newSlotId };

  if (node.type === "slot") {
    if (node.id !== slotId) return node;
    return { type: "split", direction, ratios: [0.5, 0.5], children: [node, newSlot] };
  }

  const index = node.children.findIndex((child) => child.type === "slot" && child.id === slotId);
  if (index >= 0 && node.direction === direction) {
    const half = (node.ratios[index] ?? 0) / 2;
    return {
      ...node,
      ratios: node.ratios.toSpliced(index, 1, half, half),
      children: node.children.toSpliced(index + 1, 0, newSlot),
    };
  }

  return {
    ...node,
    children: node.children.map((child) => splitSlot(child, slotId, direction, newSlotId)),
  };
}

/** Removes a slot and gives its space to the rest of its split. The only slot is never removed. */
export function removeSlot(root: LayoutNode, slotId: string): LayoutNode {
  return withoutSlot(root, slotId) ?? root;
}

function withoutSlot(node: LayoutNode, slotId: string): LayoutNode | null {
  if (node.type === "slot") return node.id === slotId ? null : node;

  const kept = node.children.flatMap((child, index) => {
    const result = withoutSlot(child, slotId);
    return result ? [{ node: result, ratio: node.ratios[index] ?? 0 }] : [];
  });

  const [only] = kept;
  if (only && kept.length === 1) return only.node;

  // A child that lost a slot can turn into a split of this same direction. Merge it into this one.
  const parts = kept.flatMap((part) => {
    if (part.node.type === "slot" || part.node.direction !== node.direction) return [part];
    const { children, ratios } = part.node;
    return children.map((child, index) => ({
      node: child,
      ratio: part.ratio * (ratios[index] ?? 0),
    }));
  });

  const total = parts.reduce((sum, part) => sum + part.ratio, 0);
  return {
    ...node,
    ratios: parts.map((part) => part.ratio / total),
    children: parts.map((part) => part.node),
  };
}

export function makeEqual(root: LayoutNode, path: SplitPath): LayoutNode {
  return updateSplit(root, path, (split) => ({
    ...split,
    ratios: split.children.map(() => 1 / split.children.length),
  }));
}

/**
 * Moves the divider after child `index` by `delta`, a fraction of the split's length. During a
 * drag, pass the layout from when the drag began and the whole distance moved since.
 */
export function moveDivider(
  root: LayoutNode,
  path: SplitPath,
  index: number,
  delta: number,
): LayoutNode {
  return updateSplit(root, path, (split) => {
    const before = split.ratios[index];
    const after = split.ratios[index + 1];
    if (before === undefined || after === undefined) return split;

    // A side can already be under the minimum after many splits. Never force it to grow.
    const smallest = Math.min(MIN_RATIO, before, after);
    const both = before + after;
    const moved = Math.min(Math.max(before + delta, smallest), both - smallest);
    return { ...split, ratios: split.ratios.toSpliced(index, 2, moved, both - moved) };
  });
}

function updateSplit(
  node: LayoutNode,
  path: SplitPath,
  update: (split: SplitNode) => SplitNode,
): LayoutNode {
  if (node.type === "slot") return node;

  const [index, ...rest] = path;
  if (index === undefined) return update(node);
  return {
    ...node,
    children: node.children.map((child, i) => (i === index ? updateSplit(child, rest, update) : child)),
  };
}
