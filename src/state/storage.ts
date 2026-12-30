import { builtInLayouts } from "../layout/built-in";
import { slotIds } from "../layout/edit";
import type { Layout, LayoutNode } from "../layout/types";
import { isChannelName } from "../twitch/channels";
import { DEFAULT_PREFERENCES, DEFAULT_STATE, settle } from "./reducer";
import type { AppState, Stream } from "./types";

export const STORAGE_KEY = "multi-stream-viewer:v3";
/** Where v1 of the site saved its streams. Never write to it. */
export const V1_STORAGE_KEY = "multi-stream-viewer:v2";

export function loadState(): AppState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) return restoreState(JSON.parse(saved));

    const imported = importFromV1(JSON.parse(localStorage.getItem(V1_STORAGE_KEY) ?? "null"));
    // Save at once, so that this happens only on the first visit.
    if (imported.streams.length > 0) saveState(imported);
    return imported;
  } catch {
    // The browser blocks storage, or the data is not JSON.
    return DEFAULT_STATE;
  }
}

/** Returns false when the browser refuses, for example because storage is full or blocked. */
export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Takes v1's streams in order. Its window positions and settings have no equal here. */
function importFromV1(input: unknown): AppState {
  const streams = list(record(input).players).map((player) => {
    const { channel, preferences } = record(player);
    const { muted, volume, quality, hidden } = record(preferences);
    return { channel, muted, volume, quality, offCanvas: hidden };
  });
  return restoreState({ streams });
}

/** Rebuilds state from untrusted data field by field, and drops whatever is invalid. */
export function restoreState(input: unknown): AppState {
  const saved = record(input);

  const streams = uniqueBy(list(saved.streams).flatMap(restoreStream), ({ channel }) => channel);
  const layouts = uniqueBy(list(saved.layouts).flatMap(restoreLayout), ({ id }) => id);

  return settle({
    streams,
    focusedChannel: stringOr(saved.focusedChannel, null),
    layouts,
    activeLayoutId: stringOr(saved.activeLayoutId, ""),
    layoutPicked: booleanOr(saved.layoutPicked, DEFAULT_STATE.layoutPicked),
    chatChannel: stringOr(saved.chatChannel, null),
    sidebarOpen: booleanOr(saved.sidebarOpen, DEFAULT_STATE.sidebarOpen),
  });
}

function restoreStream(input: unknown): Stream[] {
  const saved = record(input);
  const { channel, volume } = saved;
  if (typeof channel !== "string" || !isChannelName(channel)) return [];

  return [
    {
      channel,
      offCanvas: booleanOr(saved.offCanvas, false),
      muted: booleanOr(saved.muted, DEFAULT_PREFERENCES.muted),
      volume:
        typeof volume === "number" && volume >= 0 && volume <= 1
          ? volume
          : DEFAULT_PREFERENCES.volume,
      paused: booleanOr(saved.paused, DEFAULT_PREFERENCES.paused),
      quality: stringOr(saved.quality, DEFAULT_PREFERENCES.quality),
    },
  ];
}

function restoreLayout(input: unknown): Layout[] {
  const saved = record(input);
  const id = stringOr(saved.id, "");
  const root = restoreNode(saved.root);
  if (!id || !root || builtInLayouts.some((layout) => layout.id === id)) return [];

  const slots = slotIds(root);
  if (new Set(slots).size !== slots.length) return [];

  return [{ id, name: stringOr(saved.name, "").trim() || "Untitled", root }];
}

/** One bad node makes the whole layout invalid, because the rest would no longer fit together. */
function restoreNode(input: unknown): LayoutNode | null {
  const saved = record(input);

  if (saved.type === "slot") {
    return typeof saved.id === "string" && saved.id ? { type: "slot", id: saved.id } : null;
  }

  const { direction } = saved;
  if (saved.type !== "split" || (direction !== "row" && direction !== "column")) return null;

  const children = list(saved.children).flatMap((child) => restoreNode(child) ?? []);
  const ratios = list(saved.ratios).filter(
    (ratio): ratio is number => typeof ratio === "number" && ratio > 0 && ratio <= 1,
  );
  const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
  const valid =
    children.length >= 2 &&
    children.length === list(saved.children).length &&
    ratios.length === children.length &&
    list(saved.ratios).length === ratios.length &&
    Math.abs(total - 1) < 1e-6 &&
    children.every((child) => child.type === "slot" || child.direction !== direction);

  return valid ? { type: "split", direction, ratios, children } : null;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function stringOr<Fallback>(value: unknown, fallback: Fallback): string | Fallback {
  return typeof value === "string" ? value : fallback;
}

/** Keeps the first item for each key. */
function uniqueBy<Item>(items: Item[], keyOf: (item: Item) => string): Item[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
