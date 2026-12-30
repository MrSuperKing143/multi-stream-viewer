import { describe, expect, it } from "vitest";

import { dragRow, makeRoom } from "./reorder";

const rows = [0, 80, 160, 240].map((top) => ({ top, height: 80 }));

describe("dragRow", () => {
  it("takes a place once it covers half of that row", () => {
    expect(dragRow(rows, 1, 40)).toEqual({ offset: 40, to: 1 });
    expect(dragRow(rows, 1, 41)).toEqual({ offset: 41, to: 2 });
    expect(dragRow(rows, 1, 121)).toEqual({ offset: 121, to: 3 });
    expect(dragRow(rows, 1, -40)).toEqual({ offset: -40, to: 1 });
    expect(dragRow(rows, 1, -41)).toEqual({ offset: -41, to: 0 });
  });

  it("stays inside the list, and still reaches the first and last place", () => {
    expect(dragRow(rows, 2, -9999)).toEqual({ offset: -160, to: 0 });
    expect(dragRow(rows, 1, 9999)).toEqual({ offset: 160, to: 3 });
    expect(dragRow([{ top: 0, height: 80 }], 0, 50)).toEqual({ offset: 0, to: 0 });
  });

  it("copes with a taller row", () => {
    const mixed = [
      { top: 0, height: 80 },
      { top: 80, height: 140 },
      { top: 220, height: 80 },
    ];
    expect(dragRow(mixed, 0, 9999)).toEqual({ offset: 220, to: 2 });
    expect(dragRow(mixed, 1, -9999)).toEqual({ offset: -80, to: 0 });
    expect(dragRow(mixed, 1, 9999)).toEqual({ offset: 80, to: 2 });
  });
});

it("moves only the rows in between aside", () => {
  expect([0, 2, 3].map((index) => makeRoom(index, 1, 2, 80))).toEqual([0, -80, 0]);
  expect([0, 1, 3].map((index) => makeRoom(index, 2, 0, 80))).toEqual([80, 80, 0]);
});
