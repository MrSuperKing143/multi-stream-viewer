const TWITCH_EMBED_SCRIPT_SRC = "https://player.twitch.tv/js/embed/v1.js";

let pending: Promise<TwitchEmbed.Namespace> | null = null;

/** Loads Twitch's embed script once. A failed load can be retried. */
export function loadTwitchEmbedScript(): Promise<TwitchEmbed.Namespace> {
  if (window.Twitch?.Player) {
    return Promise.resolve(window.Twitch);
  }

  pending ??= new Promise<TwitchEmbed.Namespace>((resolve, reject) => {
    const script = document.createElement("script");

    const fail = () => {
      // A failed tag never fires again, so clear it or every retry would hang.
      script.remove();
      pending = null;
      reject(
        new Error("Couldn't load Twitch's player. An ad blocker or network filter may be blocking it."),
      );
    };

    script.src = TWITCH_EMBED_SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.Twitch?.Player ? resolve(window.Twitch) : fail());
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return pending;
}
