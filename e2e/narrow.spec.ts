import { expect, type Page, test } from "@playwright/test";

import { fakeTwitch } from "./fake-twitch";
import { canvasOf, expectNothingCoversPlayers, expectOnlyPlayers, openWith } from "./viewer";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const sidebar = (page: Page) => page.getByRole("complementary");

/** Only while the sidebar is shown. */
async function boxes(page: Page) {
  const [canvas, toggle, controls] = await Promise.all([
    canvasOf(page).boundingBox(),
    button(page, "Hide sidebar").boundingBox(),
    sidebar(page).boundingBox(),
  ]);
  if (!canvas || !toggle || !controls) throw new Error("Part of the page is missing");
  return { canvas, toggle, controls };
}

const pageOverflow = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, scrollHeight } = document.documentElement;
    return [scrollWidth - window.innerWidth, scrollHeight - window.innerHeight];
  });

for (const { width, height } of [
  { width: 899, height: 1000 },
  { width: 700, height: 600 },
  { width: 420, height: 800 },
]) {
  test(`the sidebar sits below the canvas at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await fakeTwitch(page);
    await openWith(page, {}, ["mango", "apple", "zebra"]);
    await expectOnlyPlayers(page, 3);

    const { canvas, toggle, controls } = await boxes(page);
    expect(canvas).toMatchObject({ x: 0, y: 0, width });
    expect(canvas.height).toBeGreaterThanOrEqual(300);
    expect(toggle).toMatchObject({ x: 0, y: canvas.height, width, height: 24 });
    expect(controls).toMatchObject({ x: 0, y: canvas.height + 24, width });
    expect(controls.y + controls.height).toBe(height);
    expect(await pageOverflow(page)).toEqual([0, 0]);
    await expectNothingCoversPlayers(page);

    // Everything can be reached by scrolling the sidebar, and the page stays put.
    await button(page, "Next chat").click();
    await expect(page.getByRole("heading", { name: "apple chat" })).toBeInViewport();
    // Twitch's own header and message box take up to 270 px. The rest is for the messages.
    const chat = page.locator("iframe[title='apple chat']");
    expect((await chat.boundingBox())?.height).toBeGreaterThanOrEqual(398);
    if (width >= 640) {
      const [list, feed] = await Promise.all([page.getByRole("list").boundingBox(), chat.boundingBox()]);
      expect(feed?.x).toBeGreaterThanOrEqual((list?.x ?? 0) + (list?.width ?? 0));
    }
    if (height >= 800) {
      await chat.scrollIntoViewIfNeeded();
      await expect(chat).toBeInViewport({ ratio: 0.99 });
    }
    expect(await pageOverflow(page)).toEqual([0, 0]);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await button(page, "Hide sidebar").click();
    await expect(sidebar(page)).toBeHidden();
    expect((await canvasOf(page).boundingBox())?.height).toBe(height - 24);
    expect(await pageOverflow(page)).toEqual([0, 0]);
  });
}

test("the sidebar is beside the canvas from 900 px, and crossing over reloads nothing", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  const { players, chats } = await fakeTwitch(page);
  await openWith(page, {}, ["mango", "apple"]);
  await expectOnlyPlayers(page, 2);
  await expect(page.getByRole("region", { name: "Chat" }).locator("iframe")).toHaveCount(1);
  expect((await boxes(page)).controls).toMatchObject({ x: 550, y: 0, width: 350 });

  await page.setViewportSize({ width: 899, height: 800 });
  await expect.poll(async () => (await boxes(page)).controls.x).toBe(0);
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect.poll(async () => (await boxes(page)).controls.x).toBe(850);
  await page.waitForTimeout(500);
  expect([...players].sort()).toEqual(["apple", "mango"]);
  expect(chats).toEqual(["mango"]);
});

test("the layout editor works in a narrow window", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 700 });
  await fakeTwitch(page);
  await openWith(page, {}, ["mango"]);
  await button(page, "Edit").click();
  await button(page, "Split right").click();
  await button(page, "Save").click();
  await expect(page.getByRole("combobox", { name: "Layout" }).locator("option:checked")).toHaveText("Single copy");
  expect(await pageOverflow(page)).toEqual([0, 0]);
});
