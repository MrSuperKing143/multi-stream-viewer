import type { Dispatch } from "react";

import type { Action } from "../state/reducer";
import type { AppState } from "../state/types";
import type { PlayerRuntime } from "../twitch/runtime";
import { AddForm } from "./add-form";
import { LayoutPicker } from "./layout-picker";
import styles from "./sidebar.module.css";
import { StreamList } from "./stream-list";

interface SidebarProps {
  state: AppState;
  runtimes: Record<string, PlayerRuntime | undefined>;
  saveFailed: boolean;
  dispatch: Dispatch<Action>;
  onReload: (channel: string) => void;
}

export function Sidebar({ state, runtimes, saveFailed, dispatch, onReload }: SidebarProps) {
  const { streams, sidebarOpen } = state;
  const empty = streams.length === 0;

  return (
    // Hidden, never removed, so that whatever is loaded inside stays loaded.
    <aside aria-label="Controls" className={styles.sidebar} hidden={!sidebarOpen}>
      <div className={styles.top}>
        <LayoutPicker
          onPick={(layoutId) =>
            dispatch(
              layoutId === null
                ? { type: "pick-automatic-layout" }
                : { type: "pick-layout", layoutId },
            )
          }
          state={state}
        />
        <AddForm
          autoFocus={empty}
          existingChannels={streams.map(({ channel }) => channel)}
          onAdd={(channels) => dispatch({ type: "add-streams", channels })}
        />
        {saveFailed ? (
          <p className={styles.problem} role="status">
            Your browser won’t save changes, so they will be lost when you close this page.
          </p>
        ) : null}
      </div>
      {empty ? null : (
        <StreamList dispatch={dispatch} onReload={onReload} runtimes={runtimes} state={state} />
      )}
    </aside>
  );
}
