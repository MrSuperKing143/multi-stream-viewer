import { type FormEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { makeEqual, removeSlot, slotIds, splitSlot } from "../layout/edit";
import type { Measured } from "../layout/fit";
import type { Direction, Layout, LayoutNode } from "../layout/types";
import { copyLayout, describeFit, type Draft } from "./draft";
import styles from "./layout-editor.module.css";
import { LayoutPreview, type Selection } from "./layout-preview";

interface LayoutEditorProps {
  initial: Draft;
  /** The user's saved layouts. */
  layouts: Layout[];
  /** The canvas, once it is measured. */
  measured: Measured | null;
  onSave: (layout: Layout) => void;
  onDelete: (layoutId: string) => void;
  onCancel: () => void;
}

export function LayoutEditor({
  initial,
  layouts,
  measured,
  onSave,
  onDelete,
  onCancel,
}: LayoutEditorProps) {
  const [draft, setDraft] = useState(initial);
  const { layout, copyOf } = draft;
  const { root } = layout;
  const slots = slotIds(root);
  const [selection, setSelection] = useState<Selection>({ type: "slot", id: slots[0] ?? "" });
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);

  // The button that opened the editor is gone, so continue from the preview.
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
  }, []);

  const change = (changes: Partial<Layout>) =>
    setDraft((current) => ({ ...current, layout: { ...current.layout, ...changes } }));
  const changeRoot = (next: LayoutNode) => change({ root: next });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSave({ ...layout, name: layout.name.trim() || "Untitled" });
  }

  function split(slotId: string, direction: Direction) {
    changeRoot(splitSlot(root, slotId, direction, crypto.randomUUID()));
  }

  function remove(slotId: string) {
    const next = removeSlot(root, slotId);
    const left = slotIds(next);
    // Whatever now has this number, or the last slot.
    const id = left[Math.min(slots.indexOf(slotId), left.length - 1)] ?? "";
    changeRoot(next);
    setSelection({ type: "slot", id });
  }

  // Both of these remove the button that was pressed, so move the focus on.
  function duplicate() {
    setDraft(copyLayout(layout, layouts));
    nameRef.current?.focus();
  }

  function keep() {
    flushSync(() => setConfirmingDelete(false));
    deleteRef.current?.focus();
  }

  const warning = measured && describeFit(root, measured);

  return (
    <form aria-label="Edit layout" className={styles.editor} onSubmit={handleSubmit} ref={formRef}>
      <h2>{copyOf === null ? "Edit layout" : "New layout"}</h2>
      {copyOf === null ? null : (
        <p className={styles.hint}>A copy of “{copyOf}”, which stays as it is.</p>
      )}
      <label className={styles.name}>
        Name
        <input
          autoComplete="off"
          maxLength={40}
          onChange={(event) => change({ name: event.target.value })}
          placeholder="Untitled"
          ref={nameRef}
          type="text"
          value={layout.name}
        />
      </label>

      <LayoutPreview
        aspectRatio={measured ? measured.size.width / measured.size.height : 16 / 9}
        onChange={changeRoot}
        onSelect={setSelection}
        root={root}
        selection={selection}
      />

      <div className={styles.buttons}>
        {selection.type === "slot" ? (
          <>
            <button onClick={() => split(selection.id, "row")} type="button">
              Split right
            </button>
            <button onClick={() => split(selection.id, "column")} type="button">
              Split down
            </button>
            <button
              disabled={slots.length === 1}
              onClick={() => remove(selection.id)}
              type="button"
            >
              Remove
            </button>
          </>
        ) : (
          <button onClick={() => changeRoot(makeEqual(root, selection.path))} type="button">
            Make equal
          </button>
        )}
      </div>
      <p className={styles.hint}>
        Select a slot to split or remove it. Drag a divider, or move it with the arrow keys.
      </p>
      {warning ? (
        <p className={styles.warning} role="status">
          {warning}
        </p>
      ) : null}

      <div className={styles.buttons}>
        <button className={styles.save} type="submit">
          Save
        </button>
        <button onClick={onCancel} type="button">
          Cancel
        </button>
      </div>

      {copyOf !== null ? null : confirmingDelete ? (
        <div className={styles.buttons}>
          <span>Delete this layout?</span>
          <button autoFocus onClick={keep} type="button">
            Keep
          </button>
          <button className={styles.delete} onClick={() => onDelete(layout.id)} type="button">
            Delete
          </button>
        </div>
      ) : (
        <div className={styles.buttons}>
          <button onClick={duplicate} type="button">
            Duplicate
          </button>
          <button onClick={() => setConfirmingDelete(true)} ref={deleteRef} type="button">
            Delete…
          </button>
        </div>
      )}
    </form>
  );
}
