import { useEffect, useReducer, useRef, useState } from "react";

import { viewerReducer } from "@/lib/viewer-state";
import { loadViewerState, saveViewerState } from "@/lib/viewer-storage";

const SAVE_DELAY_MS = 300;

/** The persisted workspace. Saves shortly after each change, and on page exit. */
export function useViewerState() {
  const [state, dispatch] = useReducer(viewerReducer, undefined, loadViewerState);
  const [saveFailed, setSaveFailed] = useState(false);
  const unsavedRef = useRef<typeof state | null>(null);

  useEffect(() => {
    unsavedRef.current = state;
    const timer = window.setTimeout(() => {
      unsavedRef.current = null;
      setSaveFailed(!saveViewerState(state));
    }, SAVE_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const flush = () => {
      if (unsavedRef.current) {
        saveViewerState(unsavedRef.current);
        unsavedRef.current = null;
      }
    };

    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  return { state, dispatch, saveFailed };
}
