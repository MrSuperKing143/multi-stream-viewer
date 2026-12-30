const CHANNEL_PATTERN = /^[a-z0-9_]{2,25}$/;

/** Names go into URLs, so check any name that was not parsed here. */
export function isChannelName(name: string): boolean {
  return CHANNEL_PATTERN.test(name);
}

/** First path segments on twitch.tv that are pages, not channels. */
const RESERVED_PATHS = new Set([
  "clip",
  "clips",
  "collections",
  "directory",
  "downloads",
  "drops",
  "jobs",
  "p",
  "prime",
  "search",
  "settings",
  "subscriptions",
  "team",
  "turbo",
  "videos",
  "wallet",
]);

/** Paths that wrap a channel name, such as twitch.tv/popout/<channel>/chat. */
const WRAPPER_PATHS = new Set(["embed", "moderator", "popout"]);

/** Accepts a channel name, @name or any twitch.tv channel link. */
export function parseChannel(input: string): string | null {
  const value = input.trim().toLowerCase();
  const link = value.match(/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*twitch\.tv(?:[/?#](.*))?$/);

  if (!link) {
    const name = value.replace(/^@/, "");
    return isChannelName(name) ? name : null;
  }

  const rest = link[1] ?? "";
  const channelParam = new URLSearchParams(rest.split("?")[1] ?? rest).get("channel");
  const [first = "", second] = rest.replace(/[?#].*/, "").split("/").filter(Boolean);
  const name = channelParam ?? (WRAPPER_PATHS.has(first) ? second : first);

  return name && isChannelName(name) && !RESERVED_PATHS.has(name) ? name : null;
}

export interface ParsedChannels {
  channels: string[];
  duplicates: string[];
  invalid: string[];
}

export function parseChannelList(input: string, existing: string[]): ParsedChannels {
  const result: ParsedChannels = { channels: [], duplicates: [], invalid: [] };

  for (const entry of input.split(/[\s,]+/).filter(Boolean)) {
    const channel = parseChannel(entry);

    if (!channel) {
      result.invalid.push(entry);
    } else if (existing.includes(channel)) {
      result.duplicates.push(channel);
    } else if (!result.channels.includes(channel)) {
      result.channels.push(channel);
    }
  }

  return result;
}
