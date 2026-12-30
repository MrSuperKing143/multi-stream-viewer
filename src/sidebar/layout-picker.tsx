import { builtInLayouts } from "../layout/built-in";
import type { Layout } from "../layout/types";
import styles from "./sidebar.module.css";

interface LayoutPickerProps {
  layouts: Layout[];
  activeLayoutId: string;
  onPick: (layoutId: string) => void;
}

export function LayoutPicker({ layouts, activeLayoutId, onPick }: LayoutPickerProps) {
  return (
    <label className={styles.layout}>
      Layout
      <select onChange={(event) => onPick(event.target.value)} value={activeLayoutId}>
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
