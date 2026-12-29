"use client";

import { Rnd } from "react-rnd";

import { CloseIcon, FocusLayoutIcon, HideIcon } from "@/components/control-icons";
import { useTwitchPlayer } from "@/hooks/use-twitch-player";
import { cn } from "@/lib/cn";
import { MIN_PLAYER_SIZE } from "@/lib/layout";
import styles from "@/styles/twitch-player-window.module.scss";
import type {
  LayoutMode,
  PlayerPreferences,
  PlayerRuntime,
  Rect,
  ViewerPlayer,
} from "@/types/viewer";

interface TwitchPlayerWindowProps {
  player: ViewerPlayer;
  runtime: PlayerRuntime | undefined;
  rect: Rect;
  zIndex: number;
  layoutMode: LayoutMode;
  selected: boolean;
  audible: boolean;
  /** Grid step while dragging, or null to move freely. */
  gridStep: number | null;
  reloadToken: number;
  onFocus: () => void;
  onHide: () => void;
  onPlace: (rect: Rect) => void;
  onPreferences: (preferences: Partial<PlayerPreferences>) => void;
  onReload: () => void;
  onRemove: () => void;
  onRuntime: (runtime: PlayerRuntime | null) => void;
  onSelect: () => void;
}

export function TwitchPlayerWindow({
  player,
  runtime,
  rect,
  zIndex,
  layoutMode,
  selected,
  audible,
  gridStep,
  reloadToken,
  onFocus,
  onHide,
  onPlace,
  onPreferences,
  onReload,
  onRemove,
  onRuntime,
  onSelect,
}: TwitchPlayerWindowProps) {
  const { channel } = player;
  const hostRef = useTwitchPlayer({
    channel,
    preferences: player.preferences,
    reloadToken,
    onRuntime,
    onPreferences,
  });
  const movable = layoutMode === "free";
  const step: [number, number] | undefined = gridStep ? [gridStep, gridStep] : undefined;
  const status = runtime?.status ?? "loading";

  return (
    <Rnd
      bounds="parent"
      className={cn(
        styles.window,
        movable && styles.windowMovable,
        status !== "loading" && status !== "starting" && styles.windowStarted,
        audible && styles.windowAudible,
        selected && styles.windowSelected,
      )}
      disableDragging={!movable}
      dragGrid={step}
      dragHandleClassName={styles.header}
      cancel="button"
      enableResizing={movable}
      minHeight={movable ? MIN_PLAYER_SIZE.height : undefined}
      minWidth={movable ? MIN_PLAYER_SIZE.width : undefined}
      onDragStart={onSelect}
      onDragStop={(_, { x, y }) => {
        // A plain click on the header also ends a "drag".
        if (x !== rect.x || y !== rect.y) {
          onPlace({ ...rect, x, y });
        }
      }}
      onResizeStart={onSelect}
      onResizeStop={(_, __, element, ___, position) =>
        onPlace({ ...position, width: element.offsetWidth, height: element.offsetHeight })
      }
      position={{ x: rect.x, y: rect.y }}
      resizeGrid={step}
      size={{ width: rect.width, height: rect.height }}
      style={{ zIndex }}
    >
      {status === "loading" ? <p className={styles.loading}>Loading {channel}</p> : null}

      <div className={styles.embed} ref={hostRef} />

      {/* Only for errors: covering a player that is slow to start would stop it. */}
      {status === "error" ? (
        <div className={styles.problem} role="alert">
          <p>{runtime?.error}</p>
          <button onClick={onReload} type="button">
            Reload
          </button>
        </div>
      ) : null}

      <div className={styles.header}>
        <span className={styles.name}>{channel}</span>
        {layoutMode === "focus" && selected ? null : (
          <button aria-label={`Focus ${channel}`} onClick={onFocus} title="Focus" type="button">
            <FocusLayoutIcon />
          </button>
        )}
        <button aria-label={`Hide window for ${channel}`} onClick={onHide} title="Hide" type="button">
          <HideIcon />
        </button>
        <button aria-label={`Remove ${channel}`} onClick={onRemove} title="Remove" type="button">
          <CloseIcon />
        </button>
      </div>
    </Rnd>
  );
}
