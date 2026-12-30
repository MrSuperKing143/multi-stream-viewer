import { expect, test } from "@playwright/test";

import { builtInLayouts } from "../src/layout/built-in";
import { slotIds } from "../src/layout/edit";
import { STORAGE_KEY } from "../src/state/storage";
import { fakeTwitch } from "./fake-twitch";
import {
  addStreams,
  canvasOf,
  expectNothingCoversPlayers,
  expectOnlyPlayers,
  openWith,
  playerOf,
  playerRects,
} from "./viewer";

const windows = [
  { width: 1920, height: 1080 },
  { width: 1366, height: 768 },
  { width: 1000, height: 600 },
];

for (const { id, name, root } of builtInLayouts) {
  for (const viewport of windows) {
    test(`${name} holds only uncovered players at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await fakeTwitch(page);
      await page.setViewportSize(viewport);
      const slots = slotIds(root).length;
      // One more stream than fits, which must not appear.
      const channels = Array.from({ length: slots + 1 }, (_, index) => `stream_${index + 1}`);
      await openWith(page, { activeLayoutId: id, layoutPicked: true }, channels);

      await expectOnlyPlayers(page, slots);
      await expect(playerOf(page, `stream_${slots + 1}`)).toHaveCount(0);
      await expectNothingCoversPlayers(page);

      const rects = await playerRects(page);
      for (const a of rects) {
        expect(a.width).toBeGreaterThanOrEqual(400);
        expect(a.height).toBeGreaterThanOrEqual(300);
        for (const b of rects) {
          const apart =
            a === b ||
            a.left + a.width <= b.left ||
            b.left + b.width <= a.left ||
            a.top + a.height <= b.top ||
            b.top + b.height <= a.top;
          expect(apart, `${a.channel} and ${b.channel} overlap`).toBe(true);
        }
      }

      // The players reach the end of what can be scrolled to, and go no further.
      const canvas = await canvasOf(page).evaluate((element) => ({
        width: element.scrollWidth,
        height: element.scrollHeight,
      }));
      expect(Math.max(...rects.map(({ left, width }) => left + width))).toBe(canvas.width);
      expect(Math.max(...rects.map(({ top, height }) => top + height))).toBe(canvas.height);
    });
  }
}

test("streams fill the slots in list order, not in alphabetical order", async ({ page }) => {
  await fakeTwitch(page);
  await page.setViewportSize({ width: 1966, height: 904 });
  await page.goto("/");
  await addStreams(page, "zebra mango apple");

  // 1600 px of canvas in the 1 + 2 layout.
  await expectOnlyPlayers(page, 3);
  expect(await playerRects(page)).toEqual([
    { channel: "apple", left: 1068, top: 454, width: 532, height: 450 },
    { channel: "mango", left: 1068, top: 0, width: 532, height: 450 },
    { channel: "zebra", left: 0, top: 0, width: 1064, height: 904 },
  ]);
});

test("adding streams and resizing the window reload no player", async ({ page }) => {
  const { players: loads } = await fakeTwitch(page);
  await page.goto("/");

  // Each new one sorts to a different place among the others, and changes the layout.
  for (const channel of ["mango", "apple", "zebra", "banana", "peach"]) {
    await addStreams(page, channel);
    await expect(playerOf(page, channel).locator("iframe")).toBeVisible();
  }
  for (const viewport of windows) await page.setViewportSize(viewport);

  await expectOnlyPlayers(page, 5);
  await page.waitForTimeout(1500);
  expect(loads.toSorted()).toEqual(["apple", "banana", "mango", "peach", "zebra"]);
});

test("a pause caused by scrolling is not saved, and ends when the player is back", async ({ page }) => {
  await fakeTwitch(page);
  await page.setViewportSize({ width: 1000, height: 600 });
  const others = Array.from({ length: 8 }, (_, index) => `stream_${index}`);
  await openWith(page, { activeLayoutId: "built-in-3x3", layoutPicked: true }, ["mango", ...others]);
  const isPaused = () => page.evaluate(() => window.fakePlayers?.mango?.isPaused());
  await expect.poll(isPaused).toBe(false);

  await canvasOf(page).evaluate((canvas) => canvas.scrollTo(0, canvas.scrollHeight));
  await expect(playerOf(page, "mango")).not.toBeInViewport({ ratio: 0.5 });
  await page.evaluate(() => window.fakePlayers?.mango?.pause());
  // Longer than the session waits before it blames a pause on the user.
  await page.waitForTimeout(1500);
  expect(await isPaused()).toBe(true);

  await canvasOf(page).evaluate((canvas) => canvas.scrollTo(0, 0));
  await expect.poll(isPaused).toBe(false);
});

test("a pause caused by switching browser tabs is not saved, and ends when the tab is back", async ({ page }) => {
  await fakeTwitch(page);
  await openWith(page, {}, ["mango"]);
  const isPaused = () => page.evaluate(() => window.fakePlayers?.mango?.isPaused());
  // Playwright always shows its pages, so say what the browser would.
  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { value, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await expect.poll(isPaused).toBe(false);
  // Twitch's own pause and the user's only look alike once the player has settled.
  await page.waitForTimeout(1600);

  await setHidden(true);
  await page.evaluate(() => window.fakePlayers?.mango?.pause());
  await page.waitForTimeout(1500);
  expect(await isPaused()).toBe(true);

  await setHidden(false);
  await expect.poll(isPaused).toBe(false);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).not.toContain('"paused":true');
});

test("streams keep their order after a page reload", async ({ page }) => {
  await fakeTwitch(page);
  await page.goto("/");
  await addStreams(page, "zebra mango apple");
  await expectOnlyPlayers(page, 3);
  const before = await playerRects(page);

  // Straight away, so this also covers saving when the page closes.
  await page.reload();
  await expectOnlyPlayers(page, 3);
  expect(await playerRects(page)).toEqual(before);
});

test("an empty page is a blank canvas with the add form focused", async ({ page }) => {
  await page.goto("/");
  await expect(canvasOf(page)).toBeEmpty();
  await expect(page.getByRole("textbox", { name: "Twitch channel names or links" })).toBeFocused();
});

for (const { where, viewport } of [
  { where: "below", viewport: { width: 860, height: 980 } },
  { where: "beside", viewport: { width: 1000, height: 900 } },
]) {
  test(`the sidebar ${where} the canvas does not count as covering a player that is cut off`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await fakeTwitch(page);
    await openWith(page, {}, ["mango", "apple", "zebra", "peach"]);
    await expectOnlyPlayers(page, 4);

    // This is how Twitch looks for anything on top. The browser ignores that the rest is cut off.
    const seen = await canvasOf(page).evaluate(
      (canvas) =>
        new Promise<{ cutOff: number; covered: string[] }>((resolve) => {
          const observer = new IntersectionObserver(
            (entries) => {
              observer.disconnect();
              const name = ({ target }: IntersectionObserverEntry) => (target as HTMLElement).dataset.channel ?? "";
              resolve({
                cutOff: entries.filter(({ intersectionRatio }) => intersectionRatio < 0.99).length,
                covered: entries
                  .filter((entry) => !(entry as IntersectionObserverEntry & { isVisible: boolean }).isVisible)
                  .map(name),
              });
            },
            { trackVisibility: true, delay: 100 } as IntersectionObserverInit,
          );
          for (const player of canvas.querySelectorAll("[data-channel]")) observer.observe(player);
        }),
    );
    expect(seen).toEqual({ cutOff: 2, covered: [] });
  });
}
