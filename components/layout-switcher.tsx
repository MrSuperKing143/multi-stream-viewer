import { FocusLayoutIcon, FreeLayoutIcon, GridLayoutIcon } from "@/components/control-icons";
import styles from "@/styles/layout-switcher.module.scss";
import type { LayoutMode } from "@/types/viewer";

const MODES = [
  { mode: "grid", label: "Grid", hint: "Even tiles that fill the space", Icon: GridLayoutIcon },
  { mode: "focus", label: "Focus", hint: "Selected stream large, the rest beside it", Icon: FocusLayoutIcon },
  { mode: "free", label: "Free", hint: "Drag and resize windows yourself", Icon: FreeLayoutIcon },
] as const;

interface LayoutSwitcherProps {
  mode: LayoutMode;
  onChange: (mode: LayoutMode) => void;
}

export function LayoutSwitcher({ mode, onChange }: LayoutSwitcherProps) {
  return (
    <div aria-label="Layout" className={styles.switcher} role="group">
      {MODES.map(({ mode: option, label, hint, Icon }) => (
        <button
          aria-pressed={mode === option}
          key={option}
          onClick={() => onChange(option)}
          title={hint}
          type="button"
        >
          <Icon />
          {label}
        </button>
      ))}
    </div>
  );
}
