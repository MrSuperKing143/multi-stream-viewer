import { useEffect, useReducer, useRef, useState } from "react";

import styles from "./app.module.css";
import { Canvas } from "./canvas/canvas";
import { Sidebar } from "./sidebar/sidebar";
import { reducer } from "./state/reducer";
import { activeLayout } from "./state/slots";
import { loadState, saveState } from "./state/storage";
import type { AppState } from "./state/types";

export function App() {
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const saveFailed = useSaving(state);

  return (
    <main className={styles.page}>
      <Canvas
        focusedChannel={state.focusedChannel}
        onPreferences={(channel, preferences) =>
          dispatch({ type: "set-preferences", channel, preferences })
        }
        root={activeLayout(state).root}
        streams={state.streams}
      />
      <Sidebar
        channels={state.streams.map(({ channel }) => channel)}
        onAdd={(channels) => dispatch({ type: "add-streams", channels })}
        saveFailed={saveFailed}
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
