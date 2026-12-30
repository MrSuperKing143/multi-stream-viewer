import { expect, type Page, test } from "@playwright/test";

import { fakeTwitch } from "./fake-twitch";
import { addStreams, expectOnlyPlayers, openWith, rowOf } from "./viewer";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const chat = (page: Page) => page.getByRole("region", { name: "Chat" });

/** Only this chat is shown. */
async function expectOpen(page: Page, channel: string) {
  await expect(chat(page).getByRole("heading")).toHaveText(`${channel} chat`);
  await expect(chat(page).locator("iframe:visible")).toHaveCount(1);
  await expect(chat(page).frameLocator("iframe:visible").locator("body")).toHaveText(channel);
  await expect(button(page, `Open ${channel} chat`)).toHaveAttribute("aria-pressed", "true");
}

test("the first stream added opens its chat, and later ones do not", async ({ page }) => {
  const { chats } = await fakeTwitch(page);
  await page.goto("/");
  await expect(chat(page)).toHaveCount(0);
  await addStreams(page, "mango");
  await expectOpen(page, "mango");
  await expect(chat(page).locator("iframe")).toHaveAttribute(
    "src",
    "https://www.twitch.tv/embed/mango/chat?parent=localhost&darkpopout",
  );
  await expect(button(page, "Next chat")).toBeDisabled();

  await addStreams(page, "apple zebra");
  await expectOnlyPlayers(page, 3);
  await expectOpen(page, "mango");
  expect(chats).toEqual(["mango"]);
});

test("a chat may write to the clipboard, so extensions inside it can copy messages", async ({ context, page }) => {
  // Headless browsers refuse this by default. It does not lift the block on an iframe without `allow`.
  await context.grantPermissions(["clipboard-write"]);
  await fakeTwitch(page);
  await openWith(page, {}, ["mango"]);
  await expectOpen(page, "mango");
  const body = chat(page).frameLocator("iframe:visible").locator("body");
  // Like an extension's copy button, write in answer to a click inside the chat.
  await body.evaluate((element) => {
    element.addEventListener("click", () => {
      navigator.clipboard.writeText("copied").then(
        () => (element.textContent = "copied"),
        (error: Error) => (element.textContent = error.message),
      );
    });
  });
  await body.click();
  await expect(body).toHaveText("copied");
});

test("names and buttons switch chats, and each one loads only once", async ({ page }) => {
  const { chats } = await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple", "zebra"]);
  await expectOpen(page, "mango");
  await button(page, "Next chat").click();
  await expectOpen(page, "apple");
  await button(page, "Previous chat").click();
  await button(page, "Previous chat").click();
  await expectOpen(page, "zebra");
  await button(page, "Open apple chat").click();
  await expectOpen(page, "apple");

  // None of this may touch a chat, whether it is open or hidden.
  await button(page, "Reorder zebra").press("ArrowUp");
  await button(page, "Reorder zebra").press("ArrowUp");
  await button(page, "Focus apple").click();
  await page.getByRole("combobox", { name: "Layout" }).selectOption("3 × 3");
  await button(page, "Take apple off the canvas").click();
  await button(page, "Reload mango").click();
  await button(page, "Hide sidebar").click();
  await expect(chat(page)).toBeHidden();
  await button(page, "Show sidebar").click();
  await expectOpen(page, "apple");
  await button(page, "Open mango chat").click();
  await expectOpen(page, "mango");
  await page.waitForTimeout(500);
  expect(chats).toEqual(["mango", "apple", "zebra"]);
});

test("a chat that a raid takes to a page that cannot be framed comes back", async ({ page }) => {
  const { chats } = await fakeTwitch(page);
  const raids: string[] = [];
  await page.route("https://www.twitch.tv/*/chat?*", (route) => {
    raids.push(new URL(route.request().url()).pathname);
    return route.fulfill({
      contentType: "text/html",
      headers: { "X-Frame-Options": "SAMEORIGIN" },
      body: "never shown",
    });
  });
  await openWith(page, {}, ["mango", "apple"]);
  await button(page, "Open apple chat").click();
  await expectOpen(page, "apple");
  await button(page, "Open mango chat").click();
  await expectOpen(page, "mango");

  // The second raid checks that this works more than once.
  for (const target of ["zebra", "kiwi"]) {
    await chat(page)
      .frameLocator("iframe:visible")
      .locator("body")
      .evaluate((_, to) => window.location.assign(`/${to}/chat?parent=localhost&referrer=raid`), target);
    await expect.poll(() => raids.at(-1)).toBe(`/${target}/chat`);
    await expectOpen(page, "mango");
  }

  // Nothing loads again after that, and the other chat was left alone.
  await page.waitForTimeout(500);
  expect(chats).toEqual(["mango", "apple", "mango", "mango"]);
});

test("removing the stream of the open chat switches to the next one", async ({ page }) => {
  const { chats } = await fakeTwitch(page);
  await openWith(page, { chatChannel: "apple" }, ["mango", "apple", "zebra"]);
  await expectOpen(page, "apple");
  await button(page, "Remove apple").click();
  await expectOpen(page, "zebra");
  await button(page, "Remove zebra").click();
  await expectOpen(page, "mango");
  await expect(chat(page).locator("iframe")).toHaveCount(1);

  // A stream that comes back does not bring its old chat along.
  await addStreams(page, "apple");
  await expect(rowOf(page, "apple")).toBeVisible();
  await expect(chat(page).locator("iframe")).toHaveCount(1);
  expect(chats).toEqual(["apple", "zebra", "mango"]);

  await button(page, "Remove mango").click();
  await button(page, "Remove apple").click();
  await expect(chat(page)).toHaveCount(0);
});

test("the open chat returns after a page reload, and waits for a hidden sidebar", async ({ page }) => {
  const { chats } = await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple"]);
  await button(page, "Open apple chat").click();
  await expectOpen(page, "apple");
  await button(page, "Hide sidebar").click();
  await page.reload();
  await expectOnlyPlayers(page, 2);
  expect(chats).toEqual(["mango", "apple"]);
  await button(page, "Show sidebar").click();
  await expectOpen(page, "apple");
  expect(chats).toEqual(["mango", "apple", "apple"]);
});

test("chat keeps room for messages with a full list and in a short window", async ({ page }) => {
  await fakeTwitch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await openWith(page, {}, ["s1", "s2", "s3", "s4", "s5", "s6"].map((name) => `${name}_tv`));
  await expectOpen(page, "s1_tv");
  const box = await chat(page).boundingBox();
  expect(box && box.y + box.height).toBe(768);
  expect(box?.height).toBeGreaterThanOrEqual(440);
  // The list gave up the space, and still shows two streams.
  expect((await page.getByRole("list").boundingBox())?.height).toBeGreaterThanOrEqual(160);

  await page.setViewportSize({ width: 1366, height: 500 });
  await expect.poll(async () => (await chat(page).boundingBox())?.height).toBe(440);
  const overflow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  expect(overflow).toBe(0);
});
