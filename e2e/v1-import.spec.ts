import { expect, test } from "@playwright/test";

import { V1_STORAGE_KEY } from "../src/state/storage";
import { fakeTwitch } from "./fake-twitch";
import { expectOnlyPlayers, listOrder, rowOf } from "./viewer";

test("v1's streams appear on the first load, and are imported only once", async ({ page }) => {
  await fakeTwitch(page);
  const v1 = JSON.stringify({
    players: [
      { channel: "mango", preferences: { muted: true, volume: 0.35, hidden: false, quality: "" } },
      { channel: "zebra", preferences: { muted: false, volume: 0.1, hidden: true, quality: "" } },
      { channel: "apple", preferences: { muted: false, volume: 0.1, hidden: false, quality: "" } },
    ],
  });
  await page.addInitScript(
    ([key, value]) => {
      if (window === window.top) localStorage.setItem(key, value);
    },
    [V1_STORAGE_KEY, v1] as const,
  );
  await page.goto("/");
  await expectOnlyPlayers(page, 2);
  expect(await listOrder(page)).toBe("mango zebra apple");
  await expect(rowOf(page, "mango").getByRole("slider")).toHaveValue(/^(35|0\.35)$/);

  await page.getByRole("button", { name: "Remove mango" }).click();
  await expectOnlyPlayers(page, 1);
  await page.reload();
  await expectOnlyPlayers(page, 1);
  expect(await listOrder(page)).toBe("zebra apple");
  expect(await page.evaluate((key) => localStorage.getItem(key), V1_STORAGE_KEY)).toBe(v1);
});
