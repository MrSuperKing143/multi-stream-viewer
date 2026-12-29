import type { LayoutMode, Rect, Size, ViewerPlayer } from "@/types/viewer";

/** Width of the coloured frame around each video. Keep in step with the window styles. */
const WINDOW_FRAME = 2;
/** Twitch requires the video itself to be at least 400x300. */
export const MIN_PLAYER_SIZE: Size = {
  width: 400 + WINDOW_FRAME * 2,
  height: 300 + WINDOW_FRAME * 2,
};
export const DEFAULT_PLAYER_SIZE: Size = { width: 480, height: MIN_PLAYER_SIZE.height };

const VIDEO_RATIO = 16 / 9;
const SCROLLBAR_WIDTH = 12;

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function isSameSize(left: Size, right: Size) {
  return left.width === right.width && left.height === right.height;
}

/** Keeps a window at least the minimum size and, where it fits, inside the canvas. */
export function clampRect(rect: Rect, canvas: Size): Rect {
  const width = clamp(rect.width, MIN_PLAYER_SIZE.width, Math.max(canvas.width, MIN_PLAYER_SIZE.width));
  const height = clamp(rect.height, MIN_PLAYER_SIZE.height, Math.max(canvas.height, MIN_PLAYER_SIZE.height));

  return {
    x: clamp(rect.x, 0, Math.max(canvas.width - width, 0)),
    y: clamp(rect.y, 0, Math.max(canvas.height - height, 0)),
    width,
    height,
  };
}

function fitAxis(position: number, size: number, from: number, to: number, minSize: number) {
  const ratio = to / from;
  // A window already at the minimum stays there instead of growing.
  const nextSize = ratio > 1 && size <= minSize ? size : Math.max(Math.round(size * ratio), minSize);
  const farGap = from - (position + size);
  const nextPosition = farGap < position ? to - nextSize - farGap : position;

  return { position: Math.round(nextPosition), size: nextSize };
}

/**
 * Maps a window saved against one canvas size onto another. Size scales with the
 * canvas, and each window keeps its distance to whichever edges it is nearest.
 */
export function fitRect(rect: Rect, from: Size | null, to: Size): Rect {
  if (!from || isSameSize(from, to)) {
    return clampRect(rect, to);
  }

  const x = fitAxis(rect.x, rect.width, from.width, to.width, MIN_PLAYER_SIZE.width);
  const y = fitAxis(rect.y, rect.height, from.height, to.height, MIN_PLAYER_SIZE.height);

  return clampRect({ x: x.position, y: y.position, width: x.size, height: y.size }, to);
}

/** Aligns a window to the grid lines drawn on the canvas. */
export function snapRect(rect: Rect, gridSize: number, canvas: Size): Rect {
  const snap = (value: number) => Math.round(value / gridSize) * gridSize;
  const snapSize = (value: number, min: number) =>
    Math.max(snap(value), Math.ceil(min / gridSize) * gridSize);

  return clampRect(
    {
      x: snap(rect.x),
      y: snap(rect.y),
      width: snapSize(rect.width, MIN_PLAYER_SIZE.width),
      height: snapSize(rect.height, MIN_PLAYER_SIZE.height),
    },
    canvas,
  );
}

function videoArea(size: Size) {
  const width = Math.min(size.width, size.height * VIDEO_RATIO);
  return width * (width / VIDEO_RATIO);
}

/** Splits a length into whole pixels with no gaps, so tiles meet exactly. */
function split(length: number, parts: number, index: number) {
  const start = Math.round((length * index) / parts);
  return { start, size: Math.round((length * (index + 1)) / parts) - start };
}

/** Lays out equal tiles, choosing the column count that shows the most video. */
export function gridRects(count: number, canvas: Size): Rect[] {
  if (count === 0) {
    return [];
  }

  const maxColumns = clamp(Math.floor(canvas.width / MIN_PLAYER_SIZE.width), 1, count);
  let best = { columns: 1, height: 0, area: -1 };

  for (let columns = 1; columns <= maxColumns; columns += 1) {
    const rows = Math.ceil(count / columns);
    const width = canvas.width / columns;
    const fits = canvas.height / rows >= MIN_PLAYER_SIZE.height;
    // Rows that do not fit get a natural 16:9 height and the canvas scrolls.
    const rowHeight = fits
      ? canvas.height / rows
      : Math.max(Math.round(width / VIDEO_RATIO), MIN_PLAYER_SIZE.height);
    // Any arrangement that fits beats one that needs scrolling.
    const area = videoArea({ width, height: rowHeight }) + (fits ? canvas.width * canvas.height : 0);

    if (area > best.area) {
      best = { columns, height: rowHeight * rows, area };
    }
  }

  const rows = Math.ceil(count / best.columns);

  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / best.columns);
    const inRow = row === rows - 1 ? count - row * best.columns : best.columns;
    const x = split(canvas.width, inRow, index % best.columns);
    const y = split(best.height, rows, row);
    return { x: x.start, y: y.start, width: x.size, height: y.size };
  });
}

/**
 * One large window with the rest in a strip beside or below it, whichever leaves
 * the large one bigger.
 */
export function focusRects(count: number, focusIndex: number, canvas: Size): Rect[] {
  if (count <= 1 || canvas.width < MIN_PLAYER_SIZE.width * 2) {
    const order = gridRects(count, canvas);
    // Too narrow for a strip: stack everything with the focused stream first.
    return order.map((_, index) =>
      order[index === focusIndex ? 0 : index < focusIndex ? index + 1 : index],
    );
  }

  const others = count - 1;
  const { width: railWidth, height: stripHeight } = MIN_PLAYER_SIZE;
  const beside = { width: canvas.width - railWidth, height: canvas.height };
  const below = { width: canvas.width, height: canvas.height - stripHeight };
  const stripFits =
    others * MIN_PLAYER_SIZE.width <= canvas.width && below.height >= MIN_PLAYER_SIZE.height;
  const useStrip = stripFits && videoArea(below) > videoArea(beside);
  const main = useStrip ? below : beside;
  const railHeight = Math.max(canvas.height, others * MIN_PLAYER_SIZE.height);

  return Array.from({ length: count }, (_, index) => {
    if (index === focusIndex) {
      return { x: 0, y: 0, ...main };
    }

    const position = index < focusIndex ? index : index - 1;

    if (useStrip) {
      const x = split(canvas.width, others, position);
      return { x: x.start, y: main.height, width: x.size, height: stripHeight };
    }

    const y = split(railHeight, others, position);
    return { x: main.width, y: y.start, width: railWidth, height: y.size };
  });
}

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Ids of windows partly under another one. `ids` runs from the bottom to the top. */
export function findCovered(ids: string[], rects: Record<string, Rect>): Set<string> {
  const visible = ids.filter((id) => rects[id]);

  return new Set(
    visible.filter((id, index) =>
      visible.slice(index + 1).some((above) => overlaps(rects[id], rects[above])),
    ),
  );
}

/** Finds room for a new window, cascading from the corner if there is none. */
export function findOpenRect(taken: Rect[], canvas: Size): Rect {
  const { width, height } = DEFAULT_PLAYER_SIZE;
  const columns = [0, ...taken.map((rect) => rect.x + rect.width)].sort((a, b) => a - b);
  const rows = [0, ...taken.map((rect) => rect.y + rect.height)].sort((a, b) => a - b);

  for (const y of rows) {
    for (const x of columns) {
      const fits = x + width <= canvas.width && y + height <= canvas.height;
      const rect = { x, y, width, height };

      if (fits && !taken.some((other) => overlaps(rect, other))) {
        return rect;
      }
    }
  }

  const offset = 32 + (taken.length % 6) * 36;
  return clampRect({ x: offset, y: offset, width, height }, canvas);
}

interface ArrangeInput {
  mode: LayoutMode;
  players: ViewerPlayer[];
  selectedPlayerId: string | null;
  savedCanvas: Size | null;
  canvas: Size;
}

export interface Arrangement {
  rects: Record<string, Rect>;
  /** Height the canvas has to scroll to, or its own height if everything fits. */
  contentHeight: number;
  /** Whether the canvas has to scroll. */
  overflows: boolean;
}

/** Where every visible window goes. Pure, so resizing never accumulates drift. */
export function arrange(input: ArrangeInput): Arrangement {
  const visible = input.players.filter((player) => !player.preferences.hidden);

  const place = (canvas: Size) => {
    if (input.mode === "free") {
      return visible.map((player) => fitRect(player.rect, input.savedCanvas, canvas));
    }

    if (input.mode === "focus") {
      const selected = visible.findIndex((player) => player.id === input.selectedPlayerId);
      return focusRects(visible.length, Math.max(selected, 0), canvas);
    }

    return gridRects(visible.length, canvas);
  };
  const heightOf = (rects: Rect[]) => Math.max(0, ...rects.map((rect) => rect.y + rect.height));

  let rects = place(input.canvas);

  if (heightOf(rects) > input.canvas.height) {
    rects = place({ ...input.canvas, width: input.canvas.width - SCROLLBAR_WIDTH });
  }

  const contentHeight = Math.max(heightOf(rects), input.canvas.height);

  return {
    rects: Object.fromEntries(visible.map((player, index) => [player.id, rects[index]])),
    contentHeight,
    overflows:
      contentHeight > input.canvas.height ||
      rects.some((rect) => rect.x + rect.width > input.canvas.width),
  };
}
