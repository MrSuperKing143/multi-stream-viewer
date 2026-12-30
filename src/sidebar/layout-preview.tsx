import { Fragment, type KeyboardEvent, type PointerEvent, useRef } from "react";

import { moveDivider, slotIds, type SplitPath } from "../layout/edit";
import type { LayoutNode, SplitNode } from "../layout/types";
import styles from "./layout-editor.module.css";

/** How far one press of an arrow key moves a divider, as a share of its split. */
const KEY_STEP = 0.02;

export type Selection = { type: "slot"; id: string } | { type: "split"; path: SplitPath };

interface LayoutPreviewProps {
  root: LayoutNode;
  /** Width divided by height of the canvas. */
  aspectRatio: number;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onChange: (root: LayoutNode) => void;
}

export function LayoutPreview({
  root,
  aspectRatio,
  selection,
  onSelect,
  onChange,
}: LayoutPreviewProps) {
  // The layout from when the drag began, so that rounding does not build up along the way.
  const drag = useRef<{ root: LayoutNode; start: number; length: number } | null>(null);
  const numbers = new Map(slotIds(root).map((id, index) => [id, index + 1]));

  function describe(node: LayoutNode): string {
    const slots = slotIds(node).map((id) => numbers.get(id));
    return slots.length === 1 ? `slot ${slots[0]}` : `slots ${slots[0]} to ${slots.at(-1)}`;
  }

  function renderDivider(split: SplitNode, path: SplitPath, index: number) {
    const [before, after] = [split.children[index], split.children[index + 1]];
    const [ratio = 0, nextRatio = 0] = split.ratios.slice(index, index + 2);
    if (!before || !after) return null;

    const isRow = split.direction === "row";
    const selected = selection.type === "split" && selection.path.join() === path.join();
    const positionOf = (event: PointerEvent) => (isRow ? event.clientX : event.clientY);
    const stop = () => (drag.current = null);

    function handlePointerDown(event: PointerEvent<HTMLElement>) {
      const divider = event.currentTarget;
      const parent = divider.parentElement;
      if (event.button !== 0 || !parent) return;
      // Without this, Twitch's iframes swallow the movement once the pointer is over them.
      divider.setPointerCapture(event.pointerId);
      const [whole, own] = isRow
        ? [parent.clientWidth, divider.offsetWidth]
        : [parent.clientHeight, divider.offsetHeight];
      const length = whole - own * (split.children.length - 1);
      drag.current = { root, start: positionOf(event), length };
      onSelect({ type: "split", path });
    }

    function handlePointerMove(event: PointerEvent) {
      if (!drag.current) return;
      const { root: from, start, length } = drag.current;
      onChange(moveDivider(from, path, index, (positionOf(event) - start) / length));
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && drag.current) {
        onChange(drag.current.root);
        stop();
        return;
      }
      const [back, forward] = isRow ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
      const direction = event.key === back ? -1 : event.key === forward ? 1 : 0;
      if (direction === 0 && event.key !== "Enter" && event.key !== " ") return;

      event.preventDefault();
      if (drag.current) return;
      onSelect({ type: "split", path });
      if (direction !== 0) onChange(moveDivider(root, path, index, direction * KEY_STEP));
    }

    return (
      <div
        aria-label={`Divider between ${describe(before)} and ${describe(after)}`}
        aria-orientation={isRow ? "vertical" : "horizontal"}
        aria-valuenow={Math.round((ratio / (ratio + nextRatio)) * 100)}
        className={selected ? `${styles.divider} ${styles.selected}` : styles.divider}
        onKeyDown={handleKeyDown}
        onLostPointerCapture={stop}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        role="separator"
        tabIndex={0}
      />
    );
  }

  /** `width` and `height` are the node's share of the whole canvas, from 0 to 1. */
  function renderNode(node: LayoutNode, path: SplitPath, width: number, height: number) {
    if (node.type === "slot") {
      const number = numbers.get(node.id);
      const [across, down] = [Math.round(width * 100), Math.round(height * 100)];
      return (
        <button
          aria-label={`Slot ${number}`}
          aria-pressed={selection.type === "slot" && selection.id === node.id}
          className={styles.slot}
          onClick={() => onSelect({ type: "slot", id: node.id })}
          title={`${across}% of the width, ${down}% of the height`}
          type="button"
        >
          <span className={styles.label}>
            {number}
            <span className={styles.size}>
              {across}% × {down}%
            </span>
          </span>
        </button>
      );
    }

    const isRow = node.direction === "row";
    return (
      <div className={isRow ? styles.row : styles.column}>
        {node.children.map((child, index) => {
          const ratio = node.ratios[index] ?? 0;
          return (
            <Fragment key={child.type === "slot" ? child.id : index}>
              {index > 0 ? renderDivider(node, path, index - 1) : null}
              <div className={styles.cell} style={{ flexGrow: ratio * 100 }}>
                {renderNode(
                  child,
                  [...path, index],
                  isRow ? width * ratio : width,
                  isRow ? height : height * ratio,
                )}
              </div>
            </Fragment>
          );
        })}
      </div>
    );
  }

  return (
    <div
      aria-label="Layout preview"
      className={styles.preview}
      role="group"
      style={{ aspectRatio, maxWidth: `calc(20rem * ${aspectRatio})` }}
    >
      {renderNode(root, [], 1, 1)}
    </div>
  );
}
