import { useEffect, useReducer, useRef, useState } from "react";

import styles from "./app.module.css";
import { Canvas } from "./canvas/canvas";
import type { Measured } from "./layout/fit";
import { ChevronLeftIcon, ChevronRightIcon } from "./sidebar/icons";
import { Sidebar } from "./sidebar/sidebar";
import { reducer } from "./state/reducer";
import { activeLayout } from "./state/slots";
import { loadState, saveState } from "./state/storage";
import type { AppState } from "./state/types";
import type { PlayerRuntime } from "./twitch/runtime";

export function App() {
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const saveFailed = useSaving(state);
  // What each player is doing, and how often the user reloaded it. Neither is ever saved.
  const [runtimes, setRuntimes] = useState<Record<string, PlayerRuntime | undefined>>({});
  const [reloads, setReloads] = useState<Record<string, number>>({});
  const [measured, setMeasured] = useState<Measured | null>(null);
  const { sidebarOpen } = state;
  const toggleLabel = sidebarOpen ? "Hide sidebar" : "Show sidebar";

  return (
    <main className={styles.page}>
      <Canvas
        focusedChannel={state.focusedChannel}
        measured={measured}
        onMeasure={setMeasured}
        onPreferences={(channel, preferences) =>
          dispatch({ type: "set-preferences", channel, preferences })
        }
        onRuntime={(channel, runtime) =>
          setRuntimes((current) => ({ ...current, [channel]: runtime ?? undefined }))
        }
        reloads={reloads}
        root={activeLayout(state).root}
        streams={state.streams}
      />
      <button
        aria-expanded={sidebarOpen}
        aria-label={toggleLabel}
        className={styles.toggle}
        onClick={() => dispatch({ type: "set-sidebar-open", open: !sidebarOpen })}
        title={toggleLabel}
        type="button"
      >
        {sidebarOpen ? <ChevronRightIcon /> : <ChevronLeftIcon />}
      </button>
      <Sidebar
        dispatch={dispatch}
        measured={measured}
        onReload={(channel) =>
          setReloads((current) => ({ ...current, [channel]: (current[channel] ?? 0) + 1 }))
        }
        runtimes={runtimes}
        saveFailed={saveFailed}
        state={state}
      />
    </main>
  );
}

const SAVE_DELAY_MS = 300;

/** Saves shortly after each change, and when the page closes. Returns whether saving fails. */
function useSaving(state: AppState): boolean {
  const [failed, setFailed] = useState(false);
  const unsaved = useRef<AppState | null>(null);
  const loaded = useRef(state);

  useEffect(() => {
    // Nothing to save until something changes.
    if (state === loaded.current) return;

    unsaved.current = state;
    const timer = setTimeout(() => {
      unsaved.current = null;
      setFailed(!saveState(state));
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const flush = () => {
      if (unsaved.current) saveState(unsaved.current);
      unsaved.current = null;
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  return failed;
}
