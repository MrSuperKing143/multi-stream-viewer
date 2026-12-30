import { expect, type Locator, type Page } from "@playwright/test";

import { STORAGE_KEY } from "../src/state/storage";
import type { AppState } from "../src/state/types";

export const canvasOf = (page: Page): Locator => page.getByRole("region", { name: "Streams" });

export const playerOf = (page: Page, channel: string): Locator =>
  canvasOf(page).locator(`[data-channel="${channel}"]`);

/** Opens the page with this saved state. Anything left out gets its default. */
export async function openWith(page: Page, state: Partial<AppState>, channels: string[]) {
  const streams = channels.map((channel) => ({ channel }));
  await page.addInitScript(
    ([key, value]) => {
      // Runs again on a reload, which must not undo what the page saved since. Skip Twitch's frames.
      if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, value);
    },
    [STORAGE_KEY, JSON.stringify({ ...state, streams })] as const,
  );
  await page.goto("/");
}

export async function addStreams(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Twitch channel names or links" }).fill(text);
  await page.getByRole("button", { name: "Add", exact: true }).click();
}

/** A stream's row in the sidebar. */
export const rowOf = (page: Page, channel: string): Locator =>
  page.getByRole("listitem", { name: channel, exact: true });

/** The channels in the sidebar, in order. */
export const listOrder = (page: Page) =>
  page
    .getByRole("listitem")
    .evaluateAll((rows) => rows.map((row) => row.getAttribute("aria-label")).join(" "));

/** The channels on the canvas in reading order, which is slot order in the built-in layouts. */
export async function canvasOrder(page: Page) {
  const rects = await playerRects(page);
  return rects
    .sort((a, b) => a.top - b.top || a.left - b.left)
    .map(({ channel }) => channel)
    .join(" ");
}

/** Where each player is on the canvas, by channel, sorted by channel. */
export function playerRects(page: Page) {
  return canvasOf(page).evaluate((canvas) =>
    [...canvas.querySelectorAll<HTMLElement>("[data-channel]")].map((player) => ({
      channel: player.dataset.channel ?? "",
      left: player.offsetLeft,
      top: player.offsetTop,
      width: player.offsetWidth,
      height: player.offsetHeight,
    })),
  );
}

/** The canvas holds only players, and each holds only Twitch's iframe. */
export async function expectOnlyPlayers(page: Page, count: number) {
  const canvas = canvasOf(page);
  await expect(canvas.locator("iframe")).toHaveCount(count);
  await expect(canvas.locator("> [data-channel]")).toHaveCount(count);
  await expect(canvas.locator("*")).toHaveCount(count * 2);
  expect((await canvas.textContent())?.trim()).toBe("");
}

/** Scrolls to the centre, edges and corners of every player, and looks at what is on top there. */
export async function expectNothingCoversPlayers(page: Page) {
  const covered = await canvasOf(page).evaluate((canvas) => {
    const problems: string[] = [];
    for (const player of canvas.querySelectorAll<HTMLElement>("[data-channel]")) {
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = player;
      for (const x of [0, offsetWidth / 2, offsetWidth - 1]) {
        for (const y of [0, offsetHeight / 2, offsetHeight - 1]) {
          canvas.scrollTo(
            offsetLeft + x - canvas.clientWidth / 2,
            offsetTop + y - canvas.clientHeight / 2,
          );
          const box = player.getBoundingClientRect();
          const top = document.elementFromPoint(box.left + Math.floor(x), box.top + Math.floor(y));
          if (top !== player.querySelector("iframe")) {
            problems.push(`${player.dataset.channel} at ${x},${y}: ${top?.outerHTML.slice(0, 80)}`);
          }
        }
      }
    }
    return problems;
  });
  expect(covered).toEqual([]);
}
