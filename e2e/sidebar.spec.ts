import { expect, type Page, test } from "@playwright/test";

import { fakeTwitch } from "./fake-twitch";
import {
  addStreams,
  canvasOf,
  canvasOrder,
  expectNothingCoversPlayers,
  expectOnlyPlayers,
  listOrder,
  openWith,
  playerOf,
  rowOf,
} from "./viewer";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const layout = (page: Page) => page.getByRole("combobox", { name: "Layout" });

/** What Twitch's player was told. */
const player = (page: Page, channel: string) =>
  page.evaluate((name) => {
    const fake = window.fakePlayers?.[name];
    return fake && { muted: fake.getMuted(), volume: fake.getVolume(), paused: fake.isPaused(), quality: fake.getQuality() };
  }, channel);

/** Picks a row up by its handle and moves the pointer in steps. Does not let go. */
async function drag(page: Page, channel: string, dx: number, dy: number) {
  const box = await button(page, `Reorder ${channel}`).boundingBox();
  if (!box) throw new Error(`No handle for ${channel}`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
}

test("each control changes its own player and no other", async ({ page }) => {
  const { players: loads } = await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple"]);
  await expect.poll(() => player(page, "mango")).toEqual({ muted: false, volume: 0.1, paused: false, quality: "auto" });

  await button(page, "Pause mango").click();
  await button(page, "Mute mango").click();
  await expect.poll(() => player(page, "mango")).toMatchObject({ muted: true, paused: true });
  await button(page, "Play mango").click();
  // Moving the slider of a muted stream also unmutes it.
  await page.getByRole("slider", { name: "mango volume" }).fill("40");
  await expect(button(page, "Mute mango")).toBeVisible();
  await page.getByRole("combobox", { name: "mango quality" }).selectOption("480p");
  await expect.poll(() => player(page, "mango")).toEqual({ muted: false, volume: 0.4, paused: false, quality: "480p30" });
  expect(await player(page, "apple")).toEqual({ muted: false, volume: 0.1, paused: false, quality: "auto" });

  await button(page, "Solo apple").click();
  await expect.poll(() => player(page, "mango")).toMatchObject({ muted: true });
  expect(await player(page, "apple")).toMatchObject({ muted: false });
  expect(loads.toSorted()).toEqual(["apple", "mango"]);

  await button(page, "Reload mango").click();
  await expect.poll(() => loads.toSorted()).toEqual(["apple", "mango", "mango"]);
  await expect.poll(() => player(page, "mango")).toEqual({ muted: true, volume: 0.4, paused: false, quality: "480p30" });
});

test("every control fits inside the sidebar", async ({ page }) => {
  await fakeTwitch(page);
  // Five, so that the list has a scrollbar, and the longest name Twitch allows.
  await openWith(page, {}, ["w".repeat(25), "mango", "apple", "zebra", "peach"]);
  await expectOnlyPlayers(page, 5);
  const outside = await page.getByRole("complementary").evaluate((sidebar) => {
    const box = sidebar.getBoundingClientRect();
    return [...sidebar.querySelectorAll("button, input, select")]
      .filter((control) => {
        const { left, right } = control.getBoundingClientRect();
        return left < box.left || right > box.left + sidebar.clientWidth;
      })
      .map((control) => control.getAttribute("aria-label"));
  });
  expect(outside).toEqual([]);
  expect(await page.getByRole("list").evaluate((list) => list.scrollWidth - list.clientWidth)).toBe(0);
});

test("the page itself never scrolls, with the sidebar shown or hidden", async ({ page }) => {
  await fakeTwitch(page);
  await openWith(page, { activeLayoutId: "built-in-1-3", layoutPicked: true }, ["mango", "apple", "zebra", "peach"]);
  await expectOnlyPlayers(page, 4);
  const overflow = () =>
    page.evaluate(() => {
      const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
      return {
        content: [scrollWidth - clientWidth, scrollHeight - clientHeight],
        scrollbars: [window.innerWidth - clientWidth, window.innerHeight - clientHeight],
      };
    });
  const none = { content: [0, 0], scrollbars: [0, 0] };
  expect(await overflow()).toEqual(none);
  await button(page, "Hide sidebar").click();
  await expect(page.getByRole("complementary")).toBeHidden();
  expect(await overflow()).toEqual(none);
});

test("mute all and pause all work on every stream, and turn into their opposite", async ({ page }) => {
  await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple"]);
  await expectOnlyPlayers(page, 2);
  await button(page, "Mute all").click();
  await button(page, "Pause all").click();
  for (const channel of ["mango", "apple"]) {
    await expect.poll(() => player(page, channel)).toMatchObject({ muted: true, paused: true });
  }
  await button(page, "Unmute all").click();
  await button(page, "Play all").click();
  for (const channel of ["mango", "apple"]) {
    await expect.poll(() => player(page, channel)).toMatchObject({ muted: false, paused: false });
  }
});

test("taking off, putting back and removing streams", async ({ page }) => {
  await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple", "zebra"]);
  await expectOnlyPlayers(page, 3);

  await button(page, "Take apple off the canvas").click();
  await expectOnlyPlayers(page, 2);
  await expect(rowOf(page, "apple")).toContainText("Off");
  await expect(rowOf(page, "zebra")).toContainText("Slot 2");
  for (const name of ["Focus apple", "Solo apple", "Reload apple"]) {
    await expect(button(page, name)).toBeDisabled();
  }

  await button(page, "Put apple back on the canvas").click();
  await expect(rowOf(page, "apple")).toContainText("Slot 2");
  expect(await listOrder(page)).toBe("mango apple zebra");

  for (const channel of ["mango", "apple", "zebra"]) await button(page, `Remove ${channel}`).click();
  await expect(canvasOf(page)).toBeEmpty();
  await expect(page.getByRole("textbox", { name: "Twitch channel names or links" })).toBeFocused();
});

test("rearranging the page reloads no player", async ({ page }) => {
  const { players: loads } = await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple", "zebra"]);
  await expectOnlyPlayers(page, 3);

  for (const name of ["2 × 2", "1 + 3", "3 × 2", "3 × 3", "1 + 2"]) {
    await layout(page).selectOption(name);
    await expectOnlyPlayers(page, 3);
  }

  await button(page, "Focus zebra").click();
  await expect(button(page, "Focus zebra")).toHaveAttribute("aria-pressed", "true");
  expect(await canvasOrder(page)).toBe("zebra mango apple");
  // The list does not follow the focus.
  expect(await listOrder(page)).toBe("mango apple zebra");
  await expect(rowOf(page, "zebra")).toContainText("Slot 3");
  await button(page, "Focus apple").click();
  expect(await canvasOrder(page)).toBe("apple mango zebra");
  await button(page, "Focus apple").click();
  expect(await canvasOrder(page)).toBe("mango apple zebra");

  await button(page, "Reorder zebra").press("ArrowUp");
  await button(page, "Reorder zebra").press("ArrowUp");
  expect(await listOrder(page)).toBe("zebra mango apple");
  expect(await canvasOrder(page)).toBe("zebra mango apple");

  await button(page, "Hide sidebar").click();
  await expect(page.getByRole("complementary")).toBeHidden();
  await expectOnlyPlayers(page, 3);
  await expectNothingCoversPlayers(page);
  await button(page, "Show sidebar").click();
  await expectNothingCoversPlayers(page);

  await page.waitForTimeout(1500);
  expect(loads.toSorted()).toEqual(["apple", "mango", "zebra"]);
});

test("automatic follows the number of streams, until and after another layout is picked", async ({ page }) => {
  await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple"]);
  const shown = layout(page).locator("option:checked");
  await expect(layout(page).locator("option").first()).toHaveText("Automatic (Side by side)");
  await expect(shown).toHaveText("Automatic (Side by side)");
  await addStreams(page, "zebra");
  await expect(shown).toHaveText("Automatic (1 + 2)");

  await layout(page).selectOption("3 × 3");
  await addStreams(page, "peach");
  await expect(shown).toHaveText("3 × 3");

  await layout(page).selectOption("Automatic");
  await expect(shown).toHaveText("Automatic (2 × 2)");
  await page.reload();
  await expect(shown).toHaveText("Automatic (2 × 2)");
});

test("the focus, the order and the settings survive a page reload", async ({ page }) => {
  await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple", "zebra"]);
  await button(page, "Reorder zebra").press("ArrowUp");
  await button(page, "Focus apple").click();
  await button(page, "Mute mango").click();
  await layout(page).selectOption("2 × 2");
  await page.reload();

  await expectOnlyPlayers(page, 3);
  expect(await listOrder(page)).toBe("mango zebra apple");
  expect(await canvasOrder(page)).toBe("apple mango zebra");
  await expect(button(page, "Focus apple")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Unmute mango")).toBeVisible();
  await expect(layout(page).locator("option:checked")).toHaveText("2 × 2");
});

test("a dragged row moves up and down only, over the players too, and counts when it is dropped", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 950 });
  const { players: loads } = await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple", "zebra"]);
  await expectOnlyPlayers(page, 3);
  const row = rowOf(page, "mango");
  const list = page.getByRole("list");
  const before = await row.boundingBox();
  const listBox = await list.boundingBox();
  if (!before || !listBox) throw new Error("No list");

  // Far to the left, over a player, and one and a half rows down.
  await drag(page, "mango", -700, 120);
  await expect.poll(async () => (await row.boundingBox())?.y).toBe(before.y + 120);
  expect((await row.boundingBox())?.x).toBe(before.x);
  expect(await canvasOrder(page)).toBe("mango apple zebra");
  await expectNothingCoversPlayers(page);

  // Far below the list, where the row stops at the end.
  await page.mouse.move(100, listBox.y + listBox.height + 200, { steps: 5 });
  await expect.poll(async () => (await row.boundingBox())?.y).toBe(listBox.y + listBox.height - before.height);

  await page.mouse.up();
  expect(await listOrder(page)).toBe("apple zebra mango");
  expect(await canvasOrder(page)).toBe("apple zebra mango");
  await expect(rowOf(page, "mango")).toContainText("Slot 3");
  expect(loads.toSorted()).toEqual(["apple", "mango", "zebra"]);
});

test("Escape cancels a drag", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 950 });
  await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple", "zebra"]);
  await drag(page, "mango", 0, 150);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await listOrder(page)).toBe("mango apple zebra");
  await expect(rowOf(page, "mango")).not.toHaveAttribute("style", /translate/);
});

test("the list shows four streams, and scrolls while a row is dragged near its edge", async ({ page }) => {
  // In a shorter window, the list gives up space to chat.
  await page.setViewportSize({ width: 1280, height: 950 });
  await fakeTwitch(page);
  const channels = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"].map((name) => `${name}_tv`);
  await openWith(page, {}, channels);
  const list = page.getByRole("list");
  const box = await list.boundingBox();
  const row = await rowOf(page, "s1_tv").boundingBox();
  if (!box || !row) throw new Error("No list");
  expect(box.height).toBe(row.height * 4);

  await drag(page, "s1_tv", -300, box.height - 40);
  await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBe(row.height * 4);
  await page.mouse.up();
  expect(await listOrder(page)).toBe([...channels.slice(1), "s1_tv"].join(" "));

  // The keyboard keeps the row in view and the handle focused.
  for (let step = 0; step < 7; step++) await page.keyboard.press("ArrowUp");
  expect(await listOrder(page)).toBe(channels.join(" "));
  await expect(button(page, "Reorder s1_tv")).toBeFocused();
  await expect(rowOf(page, "s1_tv")).toBeInViewport({ ratio: 1 });
});

test("a row says what is wrong with its stream", async ({ page }) => {
  await fakeTwitch(page);
  await openWith(page, { activeLayoutId: "built-in-side-by-side", layoutPicked: true }, ["mango", "apple", "zebra"]);
  await expect(rowOf(page, "mango")).toContainText("Slot 1");
  await expect(rowOf(page, "mango")).not.toContainText("Loading");
  await expect(rowOf(page, "zebra")).toContainText("Parked");

  await page.evaluate(() => window.fakePlayers?.mango?.emit("offline"));
  await expect(rowOf(page, "mango")).toContainText("Slot 1 · Offline");
  await expect(rowOf(page, "apple")).not.toContainText("Offline");
});

test("explains when Twitch's script is blocked, and Reload tries again", async ({ page }) => {
  await fakeTwitch(page);
  await page.route("https://player.twitch.tv/**", (route) => route.abort());
  await page.goto("/");
  await addStreams(page, "mango");
  await expect(rowOf(page, "mango")).toContainText("Couldn’t load");
  await expect(rowOf(page, "mango")).toContainText("ad blocker");
  await expect(canvasOf(page)).toHaveText("");

  await page.unroute("https://player.twitch.tv/**");
  await fakeTwitch(page);
  await button(page, "Reload mango").click();
  await expect(playerOf(page, "mango").locator("iframe")).toBeVisible();
  await expect(rowOf(page, "mango")).not.toContainText("Couldn’t load");
});
