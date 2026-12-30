import type { CSSProperties, ReactNode, Ref } from "react";

import type { Placement } from "../state/slots";
import type { Preferences, Stream } from "../state/types";
import type { PlayerRuntime } from "../twitch/runtime";
import {
  ChatIcon,
  CloseIcon,
  FocusIcon,
  HideIcon,
  MuteIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  ShowIcon,
  SoloIcon,
  VolumeIcon,
} from "./icons";
import { describePlacement, describeStatus, isAudible } from "./status";
import styles from "./stream-list.module.css";

interface IconButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean;
  disabled?: boolean;
  className?: string;
}

function IconButton({ label, onClick, children, pressed, disabled, className }: IconButtonProps) {
  return (
    <button
      aria-label={label}
      aria-pressed={pressed}
      className={className ? `${styles.icon} ${className}` : styles.icon}
      disabled={disabled}
      onClick={onClick}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}

export interface StreamRowActions {
  onPreferences: (preferences: Partial<Preferences>) => void;
  onVolume: (volume: number) => void;
  onSolo: () => void;
  onFocus: () => void;
  onReload: () => void;
  onOffCanvas: (offCanvas: boolean) => void;
  onRemove: () => void;
  onOpenChat: () => void;
}

interface StreamRowProps extends StreamRowActions {
  stream: Stream;
  runtime: PlayerRuntime | undefined;
  placement: Placement;
  focused: boolean;
  chatOpen: boolean;
  /** The drag handle. */
  handle: ReactNode;
  dragged: boolean;
  style: CSSProperties | undefined;
  ref?: Ref<HTMLLIElement>;
}

export function StreamRow({
  stream,
  runtime,
  placement,
  focused,
  chatOpen,
  handle,
  dragged,
  style,
  ref,
  onPreferences,
  onVolume,
  onSolo,
  onFocus,
  onReload,
  onOffCanvas,
  onRemove,
  onOpenChat,
}: StreamRowProps) {
  const { channel, muted, offCanvas, paused, quality, volume } = stream;
  const hasSlot = placement.type === "slot";
  const status = hasSlot ? describeStatus(runtime) : null;
  const qualities = runtime?.qualities ?? [];
  const percent = Math.round(volume * 100);
  const className = [
    styles.row,
    focused && styles.focused,
    isAudible(stream, runtime) && styles.audible,
    dragged && styles.dragged,
  ];

  return (
    <li aria-label={channel} className={className.filter(Boolean).join(" ")} ref={ref} style={style}>
      {handle}
      <div className={styles.content}>
        <div className={styles.line}>
          <div className={styles.about}>
            <button
              aria-label={`Open ${channel} chat`}
              aria-pressed={chatOpen}
              className={styles.name}
              onClick={onOpenChat}
              title="Open chat"
              type="button"
            >
              <span className={styles.channel}>{channel}</span>
              <ChatIcon />
            </button>
            <div className={styles.status}>
              {describePlacement(placement)}
              {status ? ` · ${status}` : null}
            </div>
          </div>
          <IconButton
            disabled={!hasSlot}
            label={`Focus ${channel}`}
            onClick={onFocus}
            pressed={focused}
          >
            <FocusIcon />
          </IconButton>
          <IconButton
            label={offCanvas ? `Put ${channel} back on the canvas` : `Take ${channel} off the canvas`}
            onClick={() => onOffCanvas(!offCanvas)}
          >
            {offCanvas ? <ShowIcon /> : <HideIcon />}
          </IconButton>
          <IconButton disabled={!hasSlot} label={`Reload ${channel}`} onClick={onReload}>
            <RefreshIcon />
          </IconButton>
          <IconButton label={`Remove ${channel}`} onClick={onRemove}>
            <CloseIcon />
          </IconButton>
        </div>

        {hasSlot && runtime?.error ? <p className={styles.error}>{runtime.error}</p> : null}

        <div className={`${styles.line} ${styles.playback}`}>
          <IconButton
            label={`${paused ? "Play" : "Pause"} ${channel}`}
            onClick={() => onPreferences({ paused: !paused })}
          >
            {paused ? <PlayIcon /> : <PauseIcon />}
          </IconButton>
          <IconButton
            className={styles.sound}
            label={`${muted ? "Unmute" : "Mute"} ${channel}`}
            onClick={() => onPreferences({ muted: !muted })}
          >
            {muted ? <MuteIcon /> : <VolumeIcon />}
          </IconButton>
          <input
            aria-label={`${channel} volume`}
            className={muted ? `${styles.volume} ${styles.volumeMuted}` : styles.volume}
            max={100}
            min={0}
            onChange={(event) => onVolume(Number(event.target.value) / 100)}
            style={{ "--filled": `${percent}%` } as CSSProperties}
            type="range"
            value={percent}
          />
          <span aria-hidden="true" className={styles.percent}>
            {percent}
          </span>
          <IconButton disabled={!hasSlot} label={`Solo ${channel}`} onClick={onSolo}>
            <SoloIcon />
          </IconButton>
          <select
            aria-label={`${channel} quality`}
            className={styles.quality}
            disabled={qualities.length === 0}
            onChange={(event) => onPreferences({ quality: event.target.value })}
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
      </div>
    </li>
  );
}
