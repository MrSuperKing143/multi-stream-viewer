import type { Ref } from "react";

import { builtInLayouts } from "../layout/built-in";
import type { Layout } from "../layout/types";
import { activeLayout } from "../state/slots";
import type { AppState } from "../state/types";
import styles from "./sidebar.module.css";

const AUTOMATIC = "automatic";

interface LayoutPickerProps {
  state: AppState;
  /** Null for automatic. */
  onPick: (layoutId: string | null) => void;
  onEdit: () => void;
  editRef: Ref<HTMLButtonElement>;
}

export function LayoutPicker({ state, onPick, onEdit, editRef }: LayoutPickerProps) {
  const { layouts, activeLayoutId, layoutPicked } = state;

  return (
    <div className={styles.layout}>
      <label htmlFor="layout">Layout</label>
      <select
        id="layout"
        onChange={({ target }) => onPick(target.value === AUTOMATIC ? null : target.value)}
        value={layoutPicked ? activeLayoutId : AUTOMATIC}
      >
        <option value={AUTOMATIC}>
          {layoutPicked ? "Automatic" : `Automatic (${activeLayout(state).name})`}
        </option>
        <optgroup label="Built in">{builtInLayouts.map(toOption)}</optgroup>
        {layouts.length > 0 ? <optgroup label="Yours">{layouts.map(toOption)}</optgroup> : null}
      </select>
      <button onClick={onEdit} ref={editRef} type="button">
        Edit
      </button>
    </div>
  );
}

const toOption = ({ id, name }: Layout) => (
  <option key={id} value={id}>
    {name}
  </option>
);
