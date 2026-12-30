import { useState } from "react";

import styles from "./chat.module.css";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

interface ChatProps {
  /** Every stream, in list order. */
  channels: string[];
  openChannel: string;
  /** Whether the sidebar is shown. A chat first loads when it can be seen. */
  visible: boolean;
  onCycle: (direction: -1 | 1) => void;
}

export function Chat({ channels, openChannel, visible, onCycle }: ChatProps) {
  // Each chat is a whole Twitch page, so load it when it is first opened, then keep it connected.
  const [loaded, setLoaded] = useState<string[]>([]);
  const wanted = loaded.filter((channel) => channels.includes(channel));
  if (visible && !wanted.includes(openChannel)) wanted.push(openChannel);
  // Moving an iframe in the page reloads it, so render in an order that never changes.
  wanted.sort();
  if (wanted.join() !== loaded.join()) setLoaded(wanted);

  const alone = channels.length < 2;

  return (
    <section aria-label="Chat" className={styles.chat}>
      <div className={styles.heading}>
        <h2>{openChannel} chat</h2>
        <button
          aria-label="Previous chat"
          disabled={alone}
          onClick={() => onCycle(-1)}
          title="Previous chat"
          type="button"
        >
          <ChevronLeftIcon />
        </button>
        <button
          aria-label="Next chat"
          disabled={alone}
          onClick={() => onCycle(1)}
          title="Next chat"
          type="button"
        >
          <ChevronRightIcon />
        </button>
      </div>
      <div className={styles.frames}>
        {loaded.map((channel) => (
          <iframe
            // Extensions such as FrankerFaceZ copy messages from inside the chat. Browsers block that by default.
            allow="clipboard-write"
            className={channel === openChannel ? styles.open : undefined}
            key={channel}
            src={`https://www.twitch.tv/embed/${channel}/chat?parent=${window.location.hostname}&darkpopout`}
            title={`${channel} chat`}
          />
        ))}
      </div>
    </section>
  );
}
