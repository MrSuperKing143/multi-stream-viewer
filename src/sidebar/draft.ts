import { builtInLayouts } from "../layout/built-in";
import { fitLayout, type Measured, SLOT_GAP } from "../layout/fit";
import { minimumSize, MIN_SLOT, type Size } from "../layout/solve";
import type { Layout, LayoutNode } from "../layout/types";
import { activeLayout } from "../state/slots";
import type { AppState } from "../state/types";

/** A layout while it is being edited. Nothing else on the page sees it until it is saved. */
export interface Draft {
  layout: Layout;
  /** The name of the layout this is a new copy of, or null when it changes a saved one. */
  copyOf: string | null;
}

/** Edits the layout in use. Built-in layouts never change, so those give a copy. */
export function startDraft(state: AppState): Draft {
  const layout = activeLayout(state);
  return builtInLayouts.includes(layout) ? copyLayout(layout, state.layouts) : { layout, copyOf: null };
}

export function copyLayout(layout: Layout, layouts: Layout[]): Draft {
  const taken = new Set(layouts.map(({ name }) => name));
  // A copy of a copy counts on, and does not become "copy copy".
  const base = `${layout.name.replace(/ copy( \d+)?$/, "")} copy`;
  let name = base;
  for (let number = 2; taken.has(name); number++) name = `${base} ${number}`;
  return { layout: { ...layout, id: crypto.randomUUID(), name }, copyOf: layout.name };
}

/** What the user should know about how this layout fits the canvas right now, if anything. */
export function describeFit(root: LayoutNode, { size, scrollbar }: Measured): string | null {
  const { scrollsX, scrollsY } = fitLayout(root, size, SLOT_GAP, scrollbar);
  if (scrollsX || scrollsY) {
    const min = minimumSize(root, SLOT_GAP);
    const canvas = `${Math.floor(size.width)} × ${Math.floor(size.height)}`;
    return `This layout needs ${min.width} × ${min.height} pixels. The canvas is ${canvas} now, so it will scroll.`;
  }
  return hasSmallSlot(root, size)
    ? "Twitch needs at least 400 × 300 pixels, so the smallest slots will be larger than they look here."
    : null;
}

/** Whether the ratios alone would make a slot too small, so that the solver has to enlarge it. */
function hasSmallSlot(node: LayoutNode, { width, height }: Size): boolean {
  if (node.type === "slot") return width < MIN_SLOT.width || height < MIN_SLOT.height;

  const gaps = SLOT_GAP * (node.children.length - 1);
  return node.children.some((child, index) => {
    const ratio = node.ratios[index] ?? 0;
    // Allow for rounding.
    return hasSmallSlot(
      child,
      node.direction === "row"
        ? { width: (width - gaps) * ratio + 0.5, height }
        : { width, height: (height - gaps) * ratio + 0.5 },
    );
  });
}
