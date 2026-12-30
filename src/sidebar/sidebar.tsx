import { AddForm } from "./add-form";
import styles from "./sidebar.module.css";

interface SidebarProps {
  channels: string[];
  saveFailed: boolean;
  onAdd: (channels: string[]) => void;
}

export function Sidebar({ channels, saveFailed, onAdd }: SidebarProps) {
  return (
    <aside aria-label="Controls" className={styles.sidebar}>
      <AddForm autoFocus={channels.length === 0} existingChannels={channels} onAdd={onAdd} />
      {saveFailed ? (
        <p className={styles.problem} role="status">
          Your browser won’t save changes, so they will be lost when you close this page.
        </p>
      ) : null}
    </aside>
  );
}
