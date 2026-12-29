"use client";

import { useState } from "react";

import { ChevronLeftIcon, ChevronRightIcon } from "@/components/control-icons";
import { cn } from "@/lib/cn";
import { buildTwitchChatUrl } from "@/lib/twitch-config";
import styles from "@/styles/chat-panel.module.scss";
import type { ViewerPlayer } from "@/types/viewer";

interface ChatPanelProps {
  players: ViewerPlayer[];
  chatPlayerId: string;
  onChange: (playerId: string) => void;
  onCycle: (direction: -1 | 1) => void;
}

export function ChatPanel({ players, chatPlayerId, onChange, onCycle }: ChatPanelProps) {
  // Each chat is a full Twitch page, so load one when first opened, then keep it.
  const [openedIds, setOpenedIds] = useState([chatPlayerId]);

  if (!openedIds.includes(chatPlayerId)) {
    setOpenedIds([...openedIds, chatPlayerId]);
  }

  // Moving an iframe in the DOM reloads it, so render in an order that never changes.
  const opened = players
    .filter((player) => openedIds.includes(player.id))
    .sort((left, right) => (left.id < right.id ? -1 : 1));

  return (
    <section aria-label="Chat" className={styles.panel}>
      <div className={styles.toolbar}>
        <select
          aria-label="Chat channel"
          onChange={(event) => onChange(event.target.value)}
          value={chatPlayerId}
        >
          {players.map((player) => (
            <option key={player.id} value={player.id}>
              {player.channel} chat
            </option>
          ))}
        </select>
        <button
          aria-label="Previous chat"
          disabled={players.length < 2}
          onClick={() => onCycle(-1)}
          title="Previous chat"
          type="button"
        >
          <ChevronLeftIcon />
        </button>
        <button
          aria-label="Next chat"
          disabled={players.length < 2}
          onClick={() => onCycle(1)}
          title="Next chat"
          type="button"
        >
          <ChevronRightIcon />
        </button>
      </div>

      <div className={styles.frames}>
        {opened.map((player) => (
          <iframe
            className={cn(styles.frame, player.id === chatPlayerId && styles.frameActive)}
            key={player.id}
            src={buildTwitchChatUrl(player.channel)}
            title={`${player.channel} chat`}
          />
        ))}
      </div>
    </section>
  );
}
