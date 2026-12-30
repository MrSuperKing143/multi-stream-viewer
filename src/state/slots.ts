import { automaticLayout, builtInLayouts } from "../layout/built-in";
import { slotIds } from "../layout/edit";
import type { Layout, LayoutNode } from "../layout/types";
import type { AppState, Stream } from "./types";

/** What a stream's row shows. Focus does not change it. */
export type Placement = { type: "slot"; number: number } | { type: "parked" } | { type: "off" };

export interface PlacedStreams {
  /** Every stream's normal place, by channel. */
  placements: Map<string, Placement>;
  /** The slot id each stream on the canvas is shown in, with focus applied, by channel. */
  canvas: Map<string, string>;
}

export function findLayout(layouts: Layout[], id: string): Layout | undefined {
  return [...builtInLayouts, ...layouts].find((layout) => layout.id === id);
}

/** The layout for these streams when the user has not picked one. Streams off the canvas do not count. */
export function automaticLayoutFor(streams: Stream[]): Layout {
  return automaticLayout(streams.filter((stream) => !stream.offCanvas).length);
}

export function activeLayout({ layouts, activeLayoutId, streams }: AppState): Layout {
  return findLayout(layouts, activeLayoutId) ?? automaticLayoutFor(streams);
}

export function placeStreams(
  streams: Stream[],
  root: LayoutNode,
  focusedChannel: string | null,
): PlacedStreams {
  const slots = slotIds(root);
  const placements = new Map<string, Placement>();
  // One entry per slot, so an empty slot still counts when focus shifts the streams along.
  const shown: (string | null)[] = slots.map(() => null);

  let next = 0;
  for (const { channel, offCanvas } of streams) {
    if (offCanvas) {
      placements.set(channel, { type: "off" });
    } else if (next < slots.length) {
      shown[next] = channel;
      next += 1;
      placements.set(channel, { type: "slot", number: next });
    } else {
      placements.set(channel, { type: "parked" });
    }
  }

  const focusedIndex = focusedChannel === null ? -1 : shown.indexOf(focusedChannel);
  if (focusedIndex >= 0) {
    shown.splice(focusedIndex, 1);
    shown.splice(largestSlotIndex(root), 0, focusedChannel);
  }

  const canvas = new Map<string, string>();
  slots.forEach((slotId, index) => {
    const channel = shown[index];
    if (channel) canvas.set(channel, slotId);
  });
  return { placements, canvas };
}

/** The slot with the biggest share of the canvas. The first one wins a tie. */
export function largestSlotIndex(root: LayoutNode): number {
  let largest = 0;
  const shares = slotShares(root, 1);
  shares.forEach((share, index) => {
    // Equal slots can differ in the last digits, depending on how they were split.
    if (share > (shares[largest] ?? 0) + 1e-9) largest = index;
  });
  return largest;
}

function slotShares(node: LayoutNode, share: number): number[] {
  if (node.type === "slot") return [share];
  return node.children.flatMap((child, index) => slotShares(child, share * (node.ratios[index] ?? 0)));
}
