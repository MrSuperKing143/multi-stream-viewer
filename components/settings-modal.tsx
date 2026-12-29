"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { ChevronDownIcon, ChevronUpIcon, CloseIcon } from "@/components/control-icons";
import { GRID_SIZE_RANGE } from "@/lib/viewer-state";
import styles from "@/styles/settings-modal.module.scss";
import type { StackOrder, ViewerPlayer, ViewerSettings } from "@/types/viewer";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className={styles.field}>
      <span>
        {label}
        {hint ? <small>{hint}</small> : null}
      </span>
      {children}
    </label>
  );
}

function GridSizeInput({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  // Holds what is being typed, since "3" on the way to "32" is out of range.
  const [draft, setDraft] = useState<string | null>(null);
  const { min, max } = GRID_SIZE_RANGE;

  function handleChange(text: string) {
    const size = Number(text);
    setDraft(text);

    if (Number.isInteger(size) && size >= min && size <= max) {
      onChange(size);
    }
  }

  return (
    <input
      max={max}
      min={min}
      onBlur={() => setDraft(null)}
      onChange={(event) => handleChange(event.target.value)}
      type="number"
      value={draft ?? value}
    />
  );
}

interface SettingsModalProps {
  players: ViewerPlayer[];
  settings: ViewerSettings;
  defaultChatPlayerId: string | null;
  saveFailed: boolean;
  onClose: () => void;
  onMovePlayer: (playerId: string, direction: -1 | 1) => void;
  onRemovePlayer: (playerId: string) => void;
  onSetDefaultChat: (playerId: string | null) => void;
  onTidyLayout: () => void;
  onUpdateSettings: (settings: Partial<ViewerSettings>) => void;
}

export function SettingsModal({
  players,
  settings,
  defaultChatPlayerId,
  saveFailed,
  onClose,
  onMovePlayer,
  onRemovePlayer,
  onSetDefaultChat,
  onTidyLayout,
  onUpdateSettings,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedBackdropRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      aria-labelledby="settings-title"
      className={styles.dialog}
      onCancel={onClose}
      // Close only if the press began on the backdrop, not when a text selection
      // or slider drag happens to end there.
      onClick={(event) => {
        if (pressedBackdropRef.current && event.target === event.currentTarget) {
          onClose();
        }
      }}
      onPointerDown={(event) => {
        pressedBackdropRef.current = event.target === event.currentTarget;
      }}
      ref={dialogRef}
    >
      <div className={styles.content}>
        <header className={styles.header}>
          <h2 id="settings-title">Settings</h2>
          <button aria-label="Close settings" onClick={onClose} title="Close" type="button">
            <CloseIcon />
          </button>
        </header>

        {saveFailed ? (
          <p className={styles.warning} role="alert">
            Your browser wouldn&apos;t save the last change, so it will be lost on reload. Storage
            may be full or turned off for this site.
          </p>
        ) : null}

        <section>
          <h3>Stream order</h3>
          <p>Sets the order in the sidebar and grid, and which windows overlap others.</p>
          {players.length === 0 ? (
            <p>No streams yet.</p>
          ) : (
            <ol className={styles.order}>
              {players.map((player, index) => (
                <li key={player.id}>
                  <span>{player.channel}</span>
                  <button
                    aria-label={`Move ${player.channel} up`}
                    disabled={index === 0}
                    onClick={() => onMovePlayer(player.id, -1)}
                    title="Move up"
                    type="button"
                  >
                    <ChevronUpIcon />
                  </button>
                  <button
                    aria-label={`Move ${player.channel} down`}
                    disabled={index === players.length - 1}
                    onClick={() => onMovePlayer(player.id, 1)}
                    title="Move down"
                    type="button"
                  >
                    <ChevronDownIcon />
                  </button>
                  <button
                    aria-label={`Remove ${player.channel} from the list`}
                    onClick={() => onRemovePlayer(player.id)}
                    title="Remove"
                    type="button"
                  >
                    <CloseIcon />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section>
          <h3>Free layout</h3>
          <Field label="Show grid lines">
            <input
              checked={settings.showGrid}
              onChange={(event) => onUpdateSettings({ showGrid: event.target.checked })}
              type="checkbox"
            />
          </Field>
          <Field label="Snap windows to the grid">
            <input
              checked={settings.snapToGrid}
              onChange={(event) => onUpdateSettings({ snapToGrid: event.target.checked })}
              type="checkbox"
            />
          </Field>
          <Field
            hint={`${GRID_SIZE_RANGE.min} to ${GRID_SIZE_RANGE.max} pixels`}
            label="Grid size"
          >
            <GridSizeInput
              onChange={(gridSize) => onUpdateSettings({ gridSize })}
              value={settings.gridSize}
            />
          </Field>
          <Field label="When windows overlap">
            <select
              onChange={(event) =>
                onUpdateSettings({ stackOrder: event.target.value as StackOrder })
              }
              value={settings.stackOrder}
            >
              <option value="last-on-top">Last in the list on top</option>
              <option value="first-on-top">First in the list on top</option>
            </select>
          </Field>
          <div className={styles.field}>
            <span>
              Tidy up
              <small>Replaces your window positions with an even grid</small>
            </span>
            <button disabled={players.length === 0} onClick={onTidyLayout} type="button">
              Tidy windows
            </button>
          </div>
        </section>

        <section>
          <h3>Chat</h3>
          <Field label="Open on load">
            <select
              onChange={(event) => onSetDefaultChat(event.target.value || null)}
              value={defaultChatPlayerId ?? ""}
            >
              <option value="">Last chat used</option>
              {players.map((player) => (
                <option key={player.id} value={player.id}>
                  {player.channel}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Switch chat when I select a stream">
            <input
              checked={settings.chatFollowsSelection}
              onChange={(event) => onUpdateSettings({ chatFollowsSelection: event.target.checked })}
              type="checkbox"
            />
          </Field>
        </section>
      </div>
    </dialog>
  );
}
