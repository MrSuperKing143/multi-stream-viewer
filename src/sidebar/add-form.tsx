import { type ClipboardEvent, type FormEvent, useEffect, useId, useRef, useState } from "react";

import { type ParsedChannels, parseChannelList } from "../twitch/channels";
import styles from "./add-form.module.css";

interface AddFormProps {
  existingChannels: string[];
  onAdd: (channels: string[]) => void;
  /** Focuses the input now, and whenever this turns true again. */
  autoFocus: boolean;
}

function describeProblems({ duplicates, invalid }: ParsedChannels) {
  const messages: string[] = [];

  if (invalid.length > 0) {
    messages.push(
      invalid.length === 1
        ? `"${invalid[0]}" isn't a Twitch channel name or link.`
        : `These aren't Twitch channels: ${invalid.join(", ")}.`,
    );
  }

  if (duplicates.length > 0) {
    messages.push(`Already added: ${duplicates.join(", ")}.`);
  }

  return messages.join(" ") || null;
}

export function AddForm({ existingChannels, onAdd, autoFocus }: AddFormProps) {
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const problemId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseChannelList(draft, existingChannels);

    if (parsed.channels.length > 0) {
      onAdd(parsed.channels);
    }

    // Leave mistakes in the box so they can be corrected.
    setDraft(parsed.invalid.join(" "));
    setProblem(describeProblems(parsed));
  }

  /** A single-line input drops line breaks, which would join pasted names. */
  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");

    if (/[\r\n]/.test(text)) {
      event.preventDefault();
      const { selectionStart, selectionEnd } = event.currentTarget;
      const start = draft.slice(0, selectionStart ?? draft.length);
      const end = draft.slice(selectionEnd ?? draft.length);
      setDraft(start + text.trim().split(/\s+/).join(" ") + end);
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <div className={styles.row}>
        <input
          aria-describedby={problem ? problemId : undefined}
          aria-invalid={problem ? true : undefined}
          aria-label="Twitch channel names or links"
          autoCapitalize="none"
          autoComplete="off"
          onChange={(event) => {
            setDraft(event.target.value);
            setProblem(null);
          }}
          onPaste={handlePaste}
          placeholder="Channel names or links"
          ref={inputRef}
          spellCheck={false}
          type="text"
          value={draft}
        />
        <button disabled={!draft.trim()} type="submit">
          Add
        </button>
      </div>
      {problem ? (
        <p className={styles.problem} id={problemId} role="status">
          {problem}
        </p>
      ) : null}
    </form>
  );
}
