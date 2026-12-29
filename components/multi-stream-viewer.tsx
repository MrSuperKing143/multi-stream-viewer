"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";

import { AddStreamForm } from "@/components/add-stream-form";
import { ChatPanel } from "@/components/chat-panel";
import { ChevronLeftIcon, ChevronRightIcon, CogIcon } from "@/components/control-icons";
import { LayoutSwitcher } from "@/components/layout-switcher";
import { PlayerControlsPanel } from "@/components/player-controls-panel";
import { SettingsModal } from "@/components/settings-modal";
import { TwitchPlayerWindow } from "@/components/twitch-player-window";
import { useElementSize } from "@/hooks/use-element-size";
import { useViewerState } from "@/hooks/use-viewer-state";
import { cn } from "@/lib/cn";
import { findCovered } from "@/lib/layout";
import { isAudible } from "@/lib/playback";
import { arrangeState } from "@/lib/viewer-state";
import styles from "@/styles/multi-stream-viewer.module.scss";
import type { PlayerRuntime } from "@/types/viewer";

export function MultiStreamViewer() {
  const { state, dispatch, saveFailed } = useViewerState();
  const [runtimeById, setRuntimeById] = useState<Record<string, PlayerRuntime | undefined>>({});
  const [reloadTokens, setReloadTokens] = useState<Record<string, number>>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const canvas = useElementSize(canvasRef);

  const { players, settings, selectedPlayerId, chatPlayerId } = state;
  const { layoutMode, sidebarOpen } = settings;
  const channels = players.map((player) => player.channel);
  const arrangement = canvas ? arrangeState(state, canvas) : null;
  // Moving an iframe in the DOM reloads it, so render in an order that never changes.
  const windows = players
    .map((player, index) => ({
      player,
      zIndex: settings.stackOrder === "last-on-top" ? index + 1 : players.length - index,
    }))
    .sort((left, right) => (left.player.id < right.player.id ? -1 : 1));
  const coveredIds = findCovered(
    [...windows].sort((left, right) => left.zIndex - right.zIndex).map(({ player }) => player.id),
    arrangement?.rects ?? {},
  );

  useEffect(() => {
    if (canvas) {
      dispatch({ type: "adopt-canvas", canvas });
    }
  }, [canvas, dispatch]);

  function setRuntime(playerId: string, runtime: PlayerRuntime | null) {
    setRuntimeById((current) => ({ ...current, [playerId]: runtime ?? undefined }));
  }

  function reload(playerId: string) {
    setReloadTokens((current) => ({ ...current, [playerId]: (current[playerId] ?? 0) + 1 }));
  }

  function addPlayers(newChannels: string[]) {
    dispatch({ type: "add-players", channels: newChannels });
  }

  return (
    <main className={cn(styles.shell, !sidebarOpen && styles.shellSidebarClosed)}>
      <div
        className={cn(
          styles.canvas,
          arrangement?.overflows && styles.canvasScrolls,
          layoutMode === "free" && settings.showGrid && styles.canvasGrid,
        )}
        ref={canvasRef}
        style={{ "--grid-size": `${settings.gridSize}px` } as CSSProperties}
      >
        {canvas && arrangement ? (
          <div className={styles.canvasContent} style={{ height: arrangement.contentHeight }}>
            {windows.map(({ player, zIndex }) => {
              const rect = arrangement.rects[player.id];

              return rect ? (
                <TwitchPlayerWindow
                  audible={isAudible(player, runtimeById[player.id])}
                  gridStep={settings.snapToGrid ? settings.gridSize : null}
                  key={player.id}
                  layoutMode={layoutMode}
                  onFocus={() => {
                    dispatch({ type: "select-player", playerId: player.id });
                    dispatch({ type: "update-settings", settings: { layoutMode: "focus" } });
                  }}
                  onHide={() =>
                    dispatch({
                      type: "set-preferences",
                      playerId: player.id,
                      preferences: { hidden: true },
                    })
                  }
                  onPlace={(nextRect) =>
                    dispatch({ type: "place-player", playerId: player.id, rect: nextRect, canvas })
                  }
                  onPreferences={(preferences) =>
                    dispatch({ type: "set-preferences", playerId: player.id, preferences })
                  }
                  onReload={() => reload(player.id)}
                  onRemove={() => dispatch({ type: "remove-player", playerId: player.id })}
                  onRuntime={(runtime) => setRuntime(player.id, runtime)}
                  onSelect={() => dispatch({ type: "select-player", playerId: player.id })}
                  player={player}
                  rect={rect}
                  reloadToken={reloadTokens[player.id] ?? 0}
                  runtime={runtimeById[player.id]}
                  selected={player.id === selectedPlayerId}
                  zIndex={zIndex}
                />
              ) : null;
            })}
          </div>
        ) : null}

        {players.length === 0 ? (
          <div className={styles.empty}>
            <h1>Which streams are you watching?</h1>
            <AddStreamForm autoFocus existingChannels={channels} onAdd={addPlayers} />
            <p>Add several at once by separating them with spaces or commas.</p>
          </div>
        ) : arrangement && Object.keys(arrangement.rects).length === 0 ? (
          <div className={styles.empty}>
            <h1>Every stream is hidden</h1>
            <button
              onClick={() => dispatch({ type: "set-all-preferences", preferences: { hidden: false } })}
              type="button"
            >
              Show all
            </button>
          </div>
        ) : null}
      </div>

      <button
        aria-expanded={sidebarOpen}
        aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
        className={styles.sidebarToggle}
        onClick={() => dispatch({ type: "update-settings", settings: { sidebarOpen: !sidebarOpen } })}
        title={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
        type="button"
      >
        {sidebarOpen ? <ChevronRightIcon /> : <ChevronLeftIcon />}
      </button>

      <aside aria-label="Controls and chat" className={styles.sidebar}>
        <div className={styles.toolbar}>
          <LayoutSwitcher
            mode={layoutMode}
            onChange={(mode) =>
              dispatch({ type: "update-settings", settings: { layoutMode: mode } })
            }
          />
          <button
            aria-label="Settings"
            className={styles.settingsButton}
            onClick={() => setSettingsOpen(true)}
            title="Settings"
            type="button"
          >
            <CogIcon />
          </button>
        </div>

        {players.length > 0 && chatPlayerId ? (
          <>
            <div className={styles.add}>
              <AddStreamForm existingChannels={channels} onAdd={addPlayers} />
            </div>
            <PlayerControlsPanel
              coveredIds={coveredIds}
              onChange={(playerId, preferences) =>
                dispatch({ type: "set-preferences", playerId, preferences })
              }
              onChangeAll={(preferences) => dispatch({ type: "set-all-preferences", preferences })}
              onReload={reload}
              onSelect={(playerId) => dispatch({ type: "select-player", playerId })}
              onSolo={(playerId) => dispatch({ type: "solo-player", playerId })}
              players={players}
              runtimeById={runtimeById}
              selectedPlayerId={selectedPlayerId}
            />
            <ChatPanel
              chatPlayerId={chatPlayerId}
              onChange={(playerId) => dispatch({ type: "set-chat", playerId })}
              onCycle={(direction) => dispatch({ type: "cycle-chat", direction })}
              players={players}
            />
          </>
        ) : (
          <p className={styles.sidebarHint}>Volume, quality and chat appear here once you add a stream.</p>
        )}
      </aside>

      {settingsOpen ? (
        <SettingsModal
          defaultChatPlayerId={state.defaultChatPlayerId}
          onClose={() => setSettingsOpen(false)}
          onMovePlayer={(playerId, direction) =>
            dispatch({ type: "move-player", playerId, direction })
          }
          onRemovePlayer={(playerId) => dispatch({ type: "remove-player", playerId })}
          onSetDefaultChat={(playerId) => dispatch({ type: "set-default-chat", playerId })}
          onTidyLayout={() => {
            if (canvas) {
              dispatch({ type: "tidy-layout", canvas });
              dispatch({ type: "update-settings", settings: { layoutMode: "free" } });
            }
          }}
          onUpdateSettings={(next) => dispatch({ type: "update-settings", settings: next })}
          players={players}
          saveFailed={saveFailed}
          settings={settings}
        />
      ) : null}
    </main>
  );
}
