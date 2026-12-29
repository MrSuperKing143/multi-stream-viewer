import { describe, expect, it } from "vitest";

import {
  findCovered,
  findOpenRect,
  fitRect,
  focusRects,
  gridRects,
  MIN_PLAYER_SIZE,
  snapRect,
} from "@/lib/layout";
import type { Rect, Size } from "@/types/viewer";

const canvases: Size[] = [
  { width: 360, height: 640 },
  { width: 900, height: 600 },
  { width: 1234, height: 900 },
  { width: 1900, height: 1000 },
  { width: 3440, height: 1440 },
];
const counts = [1, 2, 3, 4, 5, 6, 7, 9, 12];

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function expectTidy(rects: Rect[], canvas: Size) {
  rects.forEach((rect, index) => {
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(canvas.width);
    expect(rect.width).toBeGreaterThanOrEqual(Math.min(MIN_PLAYER_SIZE.width, canvas.width));
    expect(rect.height).toBeGreaterThanOrEqual(MIN_PLAYER_SIZE.height);
    rects.slice(index + 1).forEach((other) => expect(overlaps(rect, other)).toBe(false));
  });
}

describe.each(canvases)("on a $width x $height canvas", (canvas) => {
  it.each(counts)("grid places %i streams without overlap", (count) => {
    const rects = gridRects(count, canvas);
    expect(rects).toHaveLength(count);
    expectTidy(rects, canvas);
  });

  it.each(counts)("focus places %i streams without overlap", (count) => {
    for (const focusIndex of [0, count - 1]) {
      const rects = focusRects(count, focusIndex, canvas);
      expect(rects).toHaveLength(count);
      expectTidy(rects, canvas);
      expect(rects[focusIndex]).toMatchObject({ x: 0, y: 0 });
    }
  });
});

it("fills the canvas when the grid fits", () => {
  const rects = gridRects(4, { width: 1251, height: 901 });
  expect(rects[3].x + rects[3].width).toBe(1251);
  expect(rects[3].y + rects[3].height).toBe(901);
});

describe("fitRect", () => {
  const big = { width: 1900, height: 1000 };
  const small = { width: 930, height: 700 };

  it("brings a window saved on a larger screen back into view", () => {
    const rect = fitRect({ x: 1400, y: 690, width: 480, height: 300 }, big, small);
    expect(rect.x + rect.width).toBeLessThanOrEqual(small.width);
    expect(rect.y + rect.height).toBeLessThanOrEqual(small.height);
  });

  it("does so even when the original canvas size is unknown", () => {
    const rect = fitRect({ x: 1400, y: 690, width: 480, height: 300 }, null, small);
    expect(rect).toEqual({ x: 450, y: 396, width: 480, height: 304 });
  });

  it("keeps the distance to the nearest edges", () => {
    const rect = fitRect({ x: 1390, y: 20, width: 500, height: 400 }, big, { width: 1600, height: 900 });
    expect(1600 - (rect.x + rect.width)).toBe(10);
    expect(rect.y).toBe(20);
  });

  it("leaves a window alone on the same canvas", () => {
    const rect = { x: 11, y: 22, width: 500, height: 333 };
    expect(fitRect(rect, big, big)).toEqual(rect);
  });
});

it("snaps to the grid lines, not to steps from where the window was", () => {
  const rect = snapRect({ x: 128, y: 130, width: 485, height: 300 }, 24, { width: 1920, height: 1080 });
  expect(Object.values(rect).map((value) => value % 24)).toEqual([0, 0, 0, 0]);
  expect(rect.height).toBeGreaterThanOrEqual(300);
});

it("finds windows that another one covers, but not ones that only touch", () => {
  const size = { width: 480, height: 304 };
  const rects = {
    bottom: { x: 0, y: 0, ...size },
    beside: { x: 480, y: 0, ...size },
    top: { x: 100, y: 200, width: 300, height: 304 },
  };
  expect(findCovered(["bottom", "beside", "hidden", "top"], rects)).toEqual(new Set(["bottom"]));
  expect(findCovered(["top", "beside", "bottom"], rects)).toEqual(new Set(["top"]));
});

it("puts new windows in free space before overlapping", () => {
  const canvas = { width: 1000, height: 640 };
  const taken: Rect[] = [];
  for (let index = 0; index < 4; index += 1) {
    taken.push(findOpenRect(taken, canvas));
  }
  expectTidy(taken, canvas);
  expect(findOpenRect(taken, canvas).x).toBeGreaterThan(0);
});
