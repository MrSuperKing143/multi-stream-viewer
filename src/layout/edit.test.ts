import { describe, expect, it } from "vitest";

import { makeEqual, MIN_RATIO, moveDivider, removeSlot, slotIds, splitSlot } from "./edit";
import type { Direction, LayoutNode } from "./types";

const slot = (id: string): LayoutNode => ({ type: "slot", id });
const split = (direction: Direction, ratios: number[], ...children: LayoutNode[]): LayoutNode => ({
  type: "split",
  direction,
  ratios,
  children,
});

function ratiosOf(node: LayoutNode): number[] {
  if (node.type === "slot") throw new Error("Expected a split");
  return node.ratios;
}

describe("splitSlot", () => {
  it("splits the only slot", () => {
    expect(splitSlot(slot("a"), "a", "row", "b")).toEqual(split("row", [0.5, 0.5], slot("a"), slot("b")));
  });

  it("nests a split of the other direction", () => {
    const root = split("row", [0.5, 0.5], slot("a"), slot("b"));
    expect(splitSlot(root, "b", "column", "c")).toEqual(
      split("row", [0.5, 0.5], slot("a"), split("column", [0.5, 0.5], slot("b"), slot("c"))),
    );
  });

  it("adds a sibling in a split of the same direction, taking half of that slot only", () => {
    const root = split("row", [0.5, 0.5], slot("a"), slot("b"));
    expect(splitSlot(root, "a", "row", "c")).toEqual(
      split("row", [0.25, 0.25, 0.5], slot("a"), slot("c"), slot("b")),
    );
  });

  it("finds a slot deep in the tree and numbers the new one after it", () => {
    const root = split("row", [0.5, 0.5], slot("a"), split("column", [0.5, 0.5], slot("b"), slot("c")));
    expect(slotIds(splitSlot(root, "b", "row", "d"))).toEqual(["a", "b", "d", "c"]);
  });

  it("changes nothing for an unknown slot", () => {
    const root = split("row", [0.5, 0.5], slot("a"), slot("b"));
    expect(splitSlot(root, "x", "row", "c")).toEqual(root);
  });
});

describe("removeSlot", () => {
  it("keeps the only slot", () => {
    expect(removeSlot(slot("a"), "a")).toEqual(slot("a"));
  });

  it("replaces a two-child split with the child that is left", () => {
    expect(removeSlot(split("row", [0.7, 0.3], slot("a"), slot("b")), "a")).toEqual(slot("b"));
  });

  it("shares the space among the rest of the split in proportion", () => {
    const root = split("row", [0.5, 0.375, 0.125], slot("a"), slot("b"), slot("c"));
    expect(removeSlot(root, "a")).toEqual(split("row", [0.75, 0.25], slot("b"), slot("c")));
  });

  it("merges a row left directly inside a row", () => {
    const root = split(
      "row",
      [0.5, 0.5],
      slot("1"),
      split("column", [0.5, 0.5], slot("2"), split("row", [0.5, 0.5], slot("3"), slot("4"))),
    );
    expect(removeSlot(root, "2")).toEqual(
      split("row", [0.5, 0.25, 0.25], slot("1"), slot("3"), slot("4")),
    );
  });

  it("changes nothing for an unknown slot", () => {
    const root = split("row", [0.5, 0.5], slot("a"), slot("b"));
    expect(removeSlot(root, "x")).toEqual(root);
  });
});

it("never nests a split in one of the same direction, whatever the edits", () => {
  let seed = 7;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const check = (node: LayoutNode) => {
    if (node.type === "slot") return;
    expect(node.children.length).toBeGreaterThanOrEqual(2);
    expect(node.ratios).toHaveLength(node.children.length);
    expect(node.ratios.reduce((total, ratio) => total + ratio, 0)).toBeCloseTo(1, 10);
    for (const child of node.children) {
      if (child.type === "split") expect(child.direction).not.toBe(node.direction);
      check(child);
    }
  };

  let root = slot("s0");
  for (let step = 1; step <= 2000; step++) {
    const ids = slotIds(root);
    const id = ids[Math.floor(random() * ids.length)] ?? "";
    const remove = random() < ids.length / 16;
    root = remove ? removeSlot(root, id) : splitSlot(root, id, random() < 0.5 ? "row" : "column", `s${step}`);
    check(root);
  }
});

describe("makeEqual", () => {
  it("evens out only the chosen split", () => {
    const inner = split("column", [0.8, 0.2], slot("b"), slot("c"));
    const root = split("row", [0.7, 0.3], slot("a"), inner);
    expect(makeEqual(root, [])).toEqual(split("row", [0.5, 0.5], slot("a"), inner));
    expect(makeEqual(root, [1])).toEqual(
      split("row", [0.7, 0.3], slot("a"), split("column", [0.5, 0.5], slot("b"), slot("c"))),
    );
  });
});

describe("moveDivider", () => {
  const root = split("row", [0.25, 0.25, 0.5], slot("a"), slot("b"), slot("c"));

  it("moves space between its two neighbours only", () => {
    expect(ratiosOf(moveDivider(root, [], 1, 0.125))).toEqual([0.25, 0.375, 0.375]);
    expect(ratiosOf(moveDivider(root, [], 1, -0.125))).toEqual([0.25, 0.125, 0.625]);
  });

  it("stops at the smallest share on either side", () => {
    const [, before, after] = ratiosOf(moveDivider(root, [], 1, 5));
    expect(after).toBeCloseTo(MIN_RATIO);
    expect(before).toBeCloseTo(0.75 - MIN_RATIO);
    expect(ratiosOf(moveDivider(root, [], 1, -5))[1]).toBe(MIN_RATIO);
  });

  it("does not push back a side that is already smaller than that", () => {
    const narrow = split("row", [0.02, 0.98], slot("a"), slot("b"));
    expect(ratiosOf(moveDivider(narrow, [], 0, -0.01))[0]).toBe(0.02);
    expect(ratiosOf(moveDivider(narrow, [], 0, 0.01))[0]).toBeCloseTo(0.03);
  });

  it("ignores a divider that does not exist", () => {
    expect(moveDivider(root, [], 2, 0.1)).toEqual(root);
    expect(moveDivider(slot("a"), [], 0, 0.1)).toEqual(slot("a"));
  });
});
