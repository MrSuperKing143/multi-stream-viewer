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
}

export function LayoutPicker({ state, onPick }: LayoutPickerProps) {
  const { layouts, activeLayoutId, layoutPicked } = state;

  return (
    <label className={styles.layout}>
      Layout
      <select
        onChange={({ target }) => onPick(target.value === AUTOMATIC ? null : target.value)}
        value={layoutPicked ? activeLayoutId : AUTOMATIC}
      >
        <option value={AUTOMATIC}>
          {layoutPicked ? "Automatic" : `Automatic (${activeLayout(state).name})`}
        </option>
        <optgroup label="Built in">{builtInLayouts.map(toOption)}</optgroup>
        {layouts.length > 0 ? <optgroup label="Yours">{layouts.map(toOption)}</optgroup> : null}
      </select>
    </label>
  );
}

const toOption = ({ id, name }: Layout) => (
  <option key={id} value={id}>
    {name}
  </option>
);
