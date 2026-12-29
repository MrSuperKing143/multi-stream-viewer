"use client";

import { type ReactNode, useState } from "react";

import {
  ChevronDownIcon,
  ChevronRightIcon,
  HideIcon,
  MuteIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  ShowIcon,
  SoloIcon,
  VolumeIcon,
} from "@/components/control-icons";
import { cn } from "@/lib/cn";
import { isAudible } from "@/lib/playback";
import styles from "@/styles/player-controls-panel.module.scss";
import type { PlayerPreferences, PlayerRuntime, ViewerPlayer } from "@/types/viewer";

interface IconButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean;
  disabled?: boolean;
}

function IconButton({ label, onClick, children, pressed, disabled }: IconButtonProps) {
  return (
    <button
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}

function describeStatus(
  player: ViewerPlayer,
  runtime: PlayerRuntime | undefined,
  covered: boolean,
) {
  if (player.preferences.hidden) return "Hidden";
  if (runtime?.soundBlocked && runtime.status !== "blocked") return "Click the page for sound";

  switch (runtime?.status) {
    case "playing":
    case "paused":
      return null;
    case "offline":
      return "Offline";
    case "blocked":
      return "Click the page to start";
    case "starting":
    case "stalled":
      // Twitch won't autoplay a covered video, but starts it once uncovered.
      if (covered) return "Covered, so it can't start";
      return runtime.status === "stalled" ? "Didn't start, try reload" : "Loading";
    case "error":
      return "Couldn't load";
    default:
      return "Loading";
  }
}

interface PlayerStripProps {
  player: ViewerPlayer;
  runtime: PlayerRuntime | undefined;
  covered: boolean;
  selected: boolean;
  onSelect: () => void;
  onSolo: () => void;
  onReload: () => void;
  onChange: (preferences: Partial<PlayerPreferences>) => void;
}

function PlayerStrip({
  player,
  runtime,
  covered,
  selected,
  onSelect,
  onSolo,
  onReload,
  onChange,
}: PlayerStripProps) {
  const { channel } = player;
  const { hidden, muted, paused, quality, volume } = player.preferences;
  const status = describeStatus(player, runtime, covered);
  const qualities = runtime?.qualities ?? [];
  const percent = Math.round(volume * 100);

  return (
    <li
      className={cn(
        styles.strip,
        selected && styles.stripSelected,
        isAudible(player, runtime) && styles.stripAudible,
      )}
    >
      <div className={styles.stripRow}>
        <button
          aria-pressed={selected}
          className={styles.name}
          onClick={onSelect}
          title={`Select ${channel}`}
          type="button"
        >
          {channel}
        </button>
        <span className={styles.status}>{status}</span>
        <IconButton label={`Solo ${channel}`} disabled={hidden} onClick={onSolo}>
          <SoloIcon />
        </IconButton>
        <IconButton label={`Reload ${channel}`} disabled={hidden} onClick={onReload}>
          <RefreshIcon />
        </IconButton>
        <IconButton
          label={`${hidden ? "Show" : "Hide"} ${channel}`}
          onClick={() => onChange({ hidden: !hidden })}
        >
          {hidden ? <ShowIcon /> : <HideIcon />}
        </IconButton>
      </div>

      {hidden ? null : (
        <div className={styles.stripRow}>
          <IconButton
            label={`${paused ? "Play" : "Pause"} ${channel}`}
            onClick={() => onChange({ paused: !paused })}
          >
            {paused ? <PlayIcon /> : <PauseIcon />}
          </IconButton>
          <IconButton
            label={`${muted ? "Unmute" : "Mute"} ${channel}`}
            onClick={() => onChange({ muted: !muted })}
          >
            {muted ? <MuteIcon /> : <VolumeIcon />}
          </IconButton>
          <input
            aria-label={`${channel} volume`}
            className={cn(styles.volume, muted && styles.volumeMuted)}
            max={100}
            min={0}
            // Moving the slider of a muted stream means "let me hear it".
            onChange={(event) => onChange({ volume: Number(event.target.value) / 100, muted: false })}
            type="range"
            value={percent}
          />
          <span aria-hidden="true" className={styles.percent}>
            {percent}
          </span>
          <select
            aria-label={`${channel} quality`}
            className={styles.quality}
            disabled={qualities.length === 0}
            onChange={(event) => onChange({ quality: event.target.value })}
            value={qualities.some(({ group }) => group === quality) ? quality : "auto"}
          >
            {qualities.some(({ group }) => group === "auto") ? null : (
              <option value="auto">Auto</option>
            )}
            {qualities.map(({ group, name }) => (
              <option key={group} value={group}>
                {group === "auto" ? "Auto" : name.replace(" (source)", "")}
              </option>
            ))}
          </select>
        </div>
      )}
    </li>
  );
}

interface PlayerControlsPanelProps {
  players: ViewerPlayer[];
  runtimeById: Record<string, PlayerRuntime | undefined>;
  /** Streams partly under another window. */
  coveredIds: Set<string>;
  selectedPlayerId: string | null;
  onSelect: (playerId: string) => void;
  onSolo: (playerId: string) => void;
  onReload: (playerId: string) => void;
  onChange: (playerId: string, preferences: Partial<PlayerPreferences>) => void;
  onChangeAll: (preferences: Partial<PlayerPreferences>) => void;
}

export function PlayerControlsPanel({
  players,
  runtimeById,
  coveredIds,
  selectedPlayerId,
  onSelect,
  onSolo,
  onReload,
  onChange,
  onChangeAll,
}: PlayerControlsPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const allMuted = players.every((player) => player.preferences.muted);
  const allPaused = players.every((player) => player.preferences.paused);

  return (
    <section aria-label="Streams" className={styles.panel}>
      <div className={styles.heading}>
        <button
          aria-expanded={!collapsed}
          className={styles.collapse}
          onClick={() => setCollapsed(!collapsed)}
          type="button"
        >
          {collapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}
          {players.length} {players.length === 1 ? "stream" : "streams"}
        </button>
        <button onClick={() => onChangeAll({ muted: !allMuted })} type="button">
          {allMuted ? "Unmute all" : "Mute all"}
        </button>
        <button onClick={() => onChangeAll({ paused: !allPaused })} type="button">
          {allPaused ? "Play all" : "Pause all"}
        </button>
      </div>

      {collapsed ? null : (
        <ul className={styles.list}>
          {players.map((player) => (
            <PlayerStrip
              covered={coveredIds.has(player.id)}
              key={player.id}
              onChange={(preferences) => onChange(player.id, preferences)}
              onReload={() => onReload(player.id)}
              onSelect={() => onSelect(player.id)}
              onSolo={() => onSolo(player.id)}
              player={player}
              runtime={runtimeById[player.id]}
              selected={player.id === selectedPlayerId}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
