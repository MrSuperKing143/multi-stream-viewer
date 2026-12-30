import { useEffectEvent, useLayoutEffect, useRef } from "react";

import { fitLayout, type Measured, SLOT_GAP } from "../layout/fit";
import type { LayoutNode } from "../layout/types";
import { placeStreams } from "../state/slots";
import type { Preferences, Stream } from "../state/types";
import type { PlayerRuntime } from "../twitch/runtime";
import styles from "./canvas.module.css";
import { Player } from "./player";

interface CanvasProps {
  streams: Stream[];
  root: LayoutNode;
  focusedChannel: string | null;
  /** What `onMeasure` last reported. Null until then, when there are no players either. */
  measured: Measured | null;
  onMeasure: (measured: Measured) => void;
  /** A player is rebuilt when its number here changes. */
  reloads: Record<string, number>;
  onPreferences: (channel: string, preferences: Partial<Preferences>) => void;
  /** Null once the player is gone. */
  onRuntime: (channel: string, runtime: PlayerRuntime | null) => void;
}

/** Holds players and nothing else. Never add anything here that is not a player. */
export function Canvas({
  streams,
  root,
  focusedChannel,
  measured,
  onMeasure,
  reloads,
  onPreferences,
  onRuntime,
}: CanvasProps) {
  const ref = useRef<HTMLDivElement>(null);
  const report = useEffectEvent(onMeasure);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    // The border box includes the scrollbars, so showing one does not change the size.
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.borderBoxSize[0];
      if (!box) return;
      report({
        size: { width: box.inlineSize, height: box.blockSize },
        scrollbar: measureScrollbar(),
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fitted = measured && fitLayout(root, measured.size, SLOT_GAP, measured.scrollbar);
  const rects = new Map(fitted?.solved.slots.map((rect) => [rect.id, rect]));
  const { canvas: slotByChannel } = placeStreams(streams, root, focusedChannel);

  // Moving an iframe in the page reloads it, so render in an order that never changes.
  const sorted = streams.toSorted((a, b) => (a.channel < b.channel ? -1 : 1));

  return (
    <div
      aria-label="Streams"
      className={styles.canvas}
      ref={ref}
      role="region"
      style={{
        overflowX: fitted?.scrollsX ? "scroll" : "hidden",
        overflowY: fitted?.scrollsY ? "scroll" : "hidden",
      }}
    >
      {sorted.map((stream) => {
        const rect = rects.get(slotByChannel.get(stream.channel) ?? "");
        return rect ? (
          <Player
            key={stream.channel}
            onPreferences={(preferences) => onPreferences(stream.channel, preferences)}
            onRuntime={(runtime) => onRuntime(stream.channel, runtime)}
            rect={rect}
            reloadToken={reloads[stream.channel] ?? 0}
            stream={stream}
          />
        ) : null;
      })}
    </div>
  );
}

/** The width scrollbars take on this device right now. It changes with the browser's zoom. */
function measureScrollbar(): number {
  const probe = document.createElement("div");
  probe.className = styles.probe ?? "";
  document.body.append(probe);
  const width = probe.offsetWidth - probe.clientWidth;
  probe.remove();
  return width;
}
