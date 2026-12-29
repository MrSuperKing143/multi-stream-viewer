export const TWITCH_EMBED_SCRIPT_SRC = "https://player.twitch.tv/js/embed/v1.js";

function toHostname(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[:/].*$/, "");
}

/**
 * Hostnames Twitch should allow to embed it: the one being visited, then any in
 * NEXT_PUBLIC_TWITCH_PARENTS (needed only if this page is itself in an iframe).
 */
export function resolveParentDomains(
  hostname = window.location.hostname,
  configured = process.env.NEXT_PUBLIC_TWITCH_PARENTS ?? "",
) {
  const domains = [hostname, ...configured.split(/[\s,]+/)].map(toHostname).filter(Boolean);
  return domains.length > 0 ? [...new Set(domains)] : ["localhost"];
}

export function buildTwitchChatUrl(channel: string) {
  const params = resolveParentDomains().map((domain) => `parent=${encodeURIComponent(domain)}`);
  return `https://www.twitch.tv/embed/${channel}/chat?${params.join("&")}&darkpopout`;
}
