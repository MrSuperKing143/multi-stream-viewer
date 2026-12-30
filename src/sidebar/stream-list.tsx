import {
  type Dispatch,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import type { Action } from "../state/reducer";
import { activeLayout, placeStreams } from "../state/slots";
import type { AppState } from "../state/types";
import type { PlayerRuntime } from "../twitch/runtime";
import { DragIcon } from "./icons";
import { dragRow, makeRoom, type RowBox } from "./reorder";
import styles from "./stream-list.module.css";
import { StreamRow } from "./stream-row";

/** How close to the list's edge a dragged row scrolls it, and how far per frame. */
const SCROLL_EDGE = 32;
const SCROLL_STEP = 8;

interface StreamListProps {
  state: AppState;
  runtimes: Record<string, PlayerRuntime | undefined>;
  dispatch: Dispatch<Action>;
  onReload: (channel: string) => void;
}

interface Drag {
  channel: string;
  from: number;
  to: number;
  offset: number;
  height: number;
}

export function StreamList({ state, runtimes, dispatch, onReload }: StreamListProps) {
  const { streams, focusedChannel } = state;
  const { placements } = placeStreams(streams, activeLayout(state).root, focusedChannel);
  const allMuted = streams.every(({ muted }) => muted);
  const allPaused = streams.every(({ paused }) => paused);

  const [moved, setMoved] = useState("");
  const move = (channel: string, to: number) => {
    dispatch({ type: "move-stream", channel, to });
    setMoved(`${channel} is now number ${to + 1} of ${streams.length}`);
  };
  const { listRef, drag, handleProps } = useRowDrag(move);

  function moveByKey(event: KeyboardEvent<HTMLElement>, channel: string, index: number) {
    const to = index + ({ ArrowUp: -1, ArrowDown: 1 }[event.key] ?? 0);
    if (drag || to === index) return;
    event.preventDefault();
    if (to >= 0 && to < streams.length) move(channel, to);
  }

  // A row moved with the keyboard can leave the visible part of the list.
  useEffect(() => {
    if (document.activeElement?.closest("ul") === listRef.current) {
      document.activeElement?.closest("li")?.scrollIntoView({ block: "nearest" });
    }
  }, [streams.length, moved, listRef]);

  return (
    <section aria-label="Stream controls" className={styles.panel}>
      <div className={styles.heading}>
        <h2>
          {streams.length} {streams.length === 1 ? "stream" : "streams"}
        </h2>
        <button
          onClick={() => dispatch({ type: "set-all-preferences", preferences: { muted: !allMuted } })}
          type="button"
        >
          {allMuted ? "Unmute all" : "Mute all"}
        </button>
        <button
          onClick={() =>
            dispatch({ type: "set-all-preferences", preferences: { paused: !allPaused } })
          }
          type="button"
        >
          {allPaused ? "Play all" : "Pause all"}
        </button>
      </div>

      <ul className={drag ? `${styles.list} ${styles.dragging}` : styles.list} ref={listRef}>
        {streams.map((stream, index) => {
          const { channel } = stream;
          const dragged = drag?.channel === channel;
          const offset = !drag
            ? 0
            : dragged
              ? drag.offset
              : makeRoom(index, drag.from, drag.to, drag.height);

          return (
            <StreamRow
              chatOpen={channel === state.chatChannel}
              dragged={dragged}
              focused={channel === focusedChannel}
              handle={
                <button
                  aria-label={`Reorder ${channel}`}
                  className={styles.handle}
                  onKeyDown={(event) => moveByKey(event, channel, index)}
                  title="Drag, or use the up and down arrow keys"
                  type="button"
                  {...handleProps(channel, index)}
                >
                  <DragIcon />
                </button>
              }
              key={channel}
              onFocus={() => dispatch({ type: "toggle-focus", channel })}
              onOffCanvas={(offCanvas) => dispatch({ type: "set-off-canvas", channel, offCanvas })}
              onOpenChat={() => dispatch({ type: "open-chat", channel })}
              onPreferences={(preferences) =>
                dispatch({ type: "set-preferences", channel, preferences })
              }
              onReload={() => onReload(channel)}
              onRemove={() => dispatch({ type: "remove-stream", channel })}
              onSolo={() => dispatch({ type: "solo", channel })}
              onVolume={(volume) => dispatch({ type: "set-volume", channel, volume })}
              placement={placements.get(channel) ?? { type: "parked" }}
              runtime={runtimes[channel]}
              stream={stream}
              style={offset ? { transform: `translateY(${offset}px)` } : undefined}
            />
          );
        })}
      </ul>
      <p aria-live="polite" className={styles.announcement}>
        {moved}
      </p>
    </section>
  );
}

/** Drags a row by its handle, up and down only. Nothing changes until it is dropped. */
function useRowDrag(onDrop: (channel: string, to: number) => void) {
  const listRef = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // What the pointer does between renders. Heights are in the list's own scrolled coordinates.
  const pointer = useRef<{ y: number; startY: number; rows: RowBox[]; frame: number } | null>(null);

  function start(event: PointerEvent<HTMLElement>, channel: string, from: number) {
    const list = listRef.current;
    if (!list || event.button !== 0 || pointer.current) return;

    // Without this, Twitch's iframes swallow the movement once the pointer is over them.
    event.currentTarget.setPointerCapture(event.pointerId);
    const rows = Array.from(list.children as HTMLCollectionOf<HTMLElement>, (row) => ({
      top: row.offsetTop,
      height: row.offsetHeight,
    }));
    const y = event.clientY;
    pointer.current = { y, startY: y + list.scrollTop, rows, frame: 0 };
    setDrag({ channel, from, to: from, offset: 0, height: rows[from]?.height ?? 0 });

    const followPointer = () => {
      const current = pointer.current;
      if (!current) return;
      const box = list.getBoundingClientRect();
      if (current.y < box.top + SCROLL_EDGE) list.scrollTop -= SCROLL_STEP;
      if (current.y > box.bottom - SCROLL_EDGE) list.scrollTop += SCROLL_STEP;

      const next = dragRow(rows, from, current.y + list.scrollTop - current.startY);
      setDrag((shown) =>
        shown && (shown.offset !== next.offset || shown.to !== next.to)
          ? { ...shown, ...next }
          : shown,
      );
      current.frame = requestAnimationFrame(followPointer);
    };
    pointer.current.frame = requestAnimationFrame(followPointer);
  }

  function stop() {
    if (pointer.current) cancelAnimationFrame(pointer.current.frame);
    pointer.current = null;
    setDrag(null);
  }

  useEffect(
    () => () => {
      if (pointer.current) cancelAnimationFrame(pointer.current.frame);
      pointer.current = null;
    },
    [],
  );

  const handleProps = (channel: string, index: number) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => start(event, channel, index),
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (pointer.current) pointer.current.y = event.clientY;
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const list = listRef.current;
      if (!pointer.current || !drag || !list) return;
      // Worked out again, because the last movement may not have been shown yet.
      const { rows, startY } = pointer.current;
      const { to } = dragRow(rows, drag.from, event.clientY + list.scrollTop - startY);
      stop();
      if (to !== drag.from) onDrop(drag.channel, to);
    },
    // Also covers a cancelled pointer. After a normal drop there is nothing left to stop.
    onLostPointerCapture: stop,
    onKeyUp: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === "Escape") stop();
    },
  });

  return { listRef, drag, handleProps };
}
