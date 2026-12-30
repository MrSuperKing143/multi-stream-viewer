import { type Dispatch, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type { Measured } from "../layout/fit";
import type { Action } from "../state/reducer";
import type { AppState } from "../state/types";
import type { PlayerRuntime } from "../twitch/runtime";
import { AddForm } from "./add-form";
import { Chat } from "./chat";
import { type Draft, startDraft } from "./draft";
import { LayoutEditor } from "./layout-editor";
import { LayoutPicker } from "./layout-picker";
import styles from "./sidebar.module.css";
import { StreamList } from "./stream-list";

interface SidebarProps {
  state: AppState;
  runtimes: Record<string, PlayerRuntime | undefined>;
  /** The canvas, once it is measured. */
  measured: Measured | null;
  saveFailed: boolean;
  dispatch: Dispatch<Action>;
  onReload: (channel: string) => void;
}

export function Sidebar({
  state,
  runtimes,
  measured,
  saveFailed,
  dispatch,
  onReload,
}: SidebarProps) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const { streams, sidebarOpen, chatChannel } = state;
  const channels = streams.map(({ channel }) => channel);
  const empty = streams.length === 0;

  function closeEditor() {
    // The button cannot take the focus before it is shown again.
    flushSync(() => setEditing(null));
    editRef.current?.focus();
  }

  return (
    // Hidden, never removed, so that whatever is loaded inside stays loaded.
    <aside aria-label="Controls" className={styles.sidebar} hidden={!sidebarOpen}>
      {editing ? (
        <LayoutEditor
          initial={editing}
          layouts={state.layouts}
          measured={measured}
          onCancel={closeEditor}
          onDelete={(layoutId) => {
            dispatch({ type: "delete-layout", layoutId });
            closeEditor();
          }}
          onSave={(layout) => {
            dispatch({ type: "save-layout", layout });
            closeEditor();
          }}
        />
      ) : null}
      <div className={styles.watch} hidden={editing !== null}>
        <div className={styles.controls}>
          <div className={styles.top}>
            <LayoutPicker
              editRef={editRef}
              onEdit={() => setEditing(startDraft(state))}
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
              existingChannels={channels}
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
        </div>
        {chatChannel === null ? null : (
          <Chat
            channels={channels}
            onCycle={(direction) => dispatch({ type: "cycle-chat", direction })}
            openChannel={chatChannel}
            visible={sidebarOpen}
          />
        )}
      </div>
    </aside>
  );
}
