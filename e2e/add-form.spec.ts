import { expect, test } from "@playwright/test";

import { fakeTwitch } from "./fake-twitch";
import { addStreams, expectOnlyPlayers, playerOf } from "./viewer";

test("adds names and links, and explains what it could not add", async ({ page }) => {
  await fakeTwitch(page);
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Twitch channel names or links" });

  await addStreams(page, "https://www.twitch.tv/Mango, apple");
  await expectOnlyPlayers(page, 2);
  await expect(playerOf(page, "mango")).toBeVisible();
  await expect(input).toHaveValue("");

  await addStreams(page, "apple no! zebra");
  await expectOnlyPlayers(page, 3);
  await expect(page.getByRole("status")).toHaveText(
    '"no!" isn\'t a Twitch channel name or link. Already added: apple.',
  );
  await expect(input).toHaveValue("no!");
});

test("says so when the browser refuses to save", async ({ page }) => {
  await fakeTwitch(page);
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error("Full");
    };
  });
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveCount(0);
  await addStreams(page, "mango");
  await expect(page.getByRole("status")).toContainText("won’t save changes");
  await expectOnlyPlayers(page, 1);
});
