import { expect, type Page, test } from "@playwright/test";

import { builtInLayouts } from "../src/layout/built-in";
import type { Layout } from "../src/layout/types";
import { fakeTwitch } from "./fake-twitch";
import {
  addStreams,
  expectNothingCoversPlayers,
  expectOnlyPlayers,
  openWith,
  playerRects,
} from "./viewer";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const editor = (page: Page) => page.getByRole("form", { name: "Edit layout" });
const nameField = (page: Page) => editor(page).getByRole("textbox", { name: "Name" });
const slots = (page: Page) => editor(page).getByRole("button", { name: /^Slot \d+$/ });
const divider = (page: Page, name: string) =>
  page.getByRole("separator", { name: `Divider between ${name}`, exact: true });
const picked = (page: Page) =>
  page.getByRole("combobox", { name: "Layout" }).locator("option:checked");

const single = builtInLayouts.find(({ root }) => root.type === "slot")?.id ?? "";
const mine: Layout = {
  id: "mine",
  name: "Mine",
  root: {
    type: "split",
    direction: "row",
    ratios: [0.7, 0.3],
    children: [
      { type: "slot", id: "a" },
      { type: "slot", id: "b" },
    ],
  },
};
const withMine = { layouts: [mine], activeLayoutId: "mine", layoutPicked: true };

const rectOf = async (page: Page, channel: string) =>
  (await playerRects(page)).find((rect) => rect.channel === channel);

/** Drags from the middle of a divider, and leaves the button down. */
async function startDrag(page: Page, name: string, x: number, y: number) {
  const box = await divider(page, name).boundingBox();
  if (!box) throw new Error(`No divider between ${name}`);
  const [startX, startY] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + x, startY + y, { steps: 5 });
}

test("a layout can be built with the mouse, and only saving changes the canvas", async ({ page }) => {
  await page.setViewportSize({ width: 1900, height: 1000 });
  const { players, chats } = await fakeTwitch(page);
  await openWith(page, { activeLayoutId: single, layoutPicked: true }, ["mango"]);
  await addStreams(page, "apple zebra");
  await expectOnlyPlayers(page, 1);
  const before = await playerRects(page);

  await button(page, "Edit").click();
  await expect(slots(page)).toHaveCount(1);
  await expect(button(page, "Remove")).toBeDisabled();
  await button(page, "Split right").click();
  await button(page, "Slot 2").click();
  await button(page, "Split down").click();
  await expect(slots(page)).toHaveCount(3);

  await startDrag(page, "slot 1 and slots 2 to 3", 60, 0);
  await page.mouse.up();
  const share = divider(page, "slot 1 and slots 2 to 3");
  expect(Number(await share.getAttribute("aria-valuenow"))).toBeGreaterThan(60);
  await nameField(page).fill("Big left");
  expect(await playerRects(page)).toEqual(before);

  await button(page, "Save").click();
  await expect(editor(page)).toHaveCount(0);
  await expect(picked(page)).toHaveText("Big left");
  await expect(button(page, "Edit")).toBeFocused();
  await expectOnlyPlayers(page, 3);
  const [apple, mango, zebra] = await playerRects(page);
  expect(mango?.width).toBeGreaterThan((apple?.width ?? 0) * 1.5);
  expect(apple?.left).toBe(zebra?.left);
  expect(zebra?.top).toBeGreaterThan(apple?.top ?? 0);
  await expectNothingCoversPlayers(page);
  expect([...players].sort()).toEqual(["apple", "mango", "zebra"]);
  expect(chats).toEqual(["mango"]);

  await page.reload();
  await expect(picked(page)).toHaveText("Big left");
});

test("a layout can be built with only the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1900, height: 1000 });
  await fakeTwitch(page);
  await openWith(page, { activeLayoutId: single, layoutPicked: true }, ["mango", "apple"]);
  await button(page, "Edit").focus();
  await page.keyboard.press("Enter");
  await expect(button(page, "Slot 1")).toBeFocused();

  const tabTo = async (name: string) => {
    for (let presses = 0; presses < 15; presses++) {
      await page.keyboard.press("Tab");
      const focused = page.locator(":focus");
      const label = await focused.evaluate(
        (element) => element.getAttribute("aria-label") ?? element.textContent,
      );
      if (label === name) return;
    }
    throw new Error(`Tab never reached ${name}`);
  };
  await tabTo("Split right");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Shift+Tab"); // Slot 2
  await page.keyboard.press("Shift+Tab"); // The divider
  const share = divider(page, "slot 1 and slot 2");
  await expect(share).toBeFocused();
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  await expect(share).toHaveAttribute("aria-valuenow", "60");
  await page.keyboard.press("ArrowLeft");
  await expect(share).toHaveAttribute("aria-valuenow", "58");
  await tabTo("Save");
  await page.keyboard.press("Space");

  await expect(picked(page)).toContainText("copy");
  await expectOnlyPlayers(page, 2);
  const [apple, mango] = await playerRects(page);
  expect((mango?.width ?? 0) / ((mango?.width ?? 0) + (apple?.width ?? 0))).toBeCloseTo(0.58, 2);
});

test("cancelling keeps the saved layout, and escape cancels a drag", async ({ page }) => {
  await page.setViewportSize({ width: 1900, height: 1000 });
  await fakeTwitch(page);
  await openWith(page, withMine, ["mango", "apple"]);
  const before = await rectOf(page, "mango");
  await button(page, "Edit").click();
  await expect(nameField(page)).toHaveValue("Mine");

  await startDrag(page, "slot 1 and slot 2", -80, 0);
  const share = divider(page, "slot 1 and slot 2");
  await expect(share).not.toHaveAttribute("aria-valuenow", "70");
  await page.keyboard.press("Escape");
  await expect(share).toHaveAttribute("aria-valuenow", "70");
  await page.mouse.move(400, 400);
  await page.mouse.up();
  await expect(share).toHaveAttribute("aria-valuenow", "70");

  await button(page, "Make equal").click();
  await expect(share).toHaveAttribute("aria-valuenow", "50");
  await nameField(page).fill("Other");
  await button(page, "Cancel").click();
  await expect(picked(page)).toHaveText("Mine");
  expect(await rectOf(page, "mango")).toEqual(before);
  await button(page, "Edit").click();
  await expect(nameField(page)).toHaveValue("Mine");
  await expect(share).toHaveAttribute("aria-valuenow", "70");
});

test("each slot shows its share of the canvas, where it fits", async ({ page }) => {
  await page.setViewportSize({ width: 1900, height: 1000 });
  await fakeTwitch(page);
  await openWith(page, withMine, ["mango"]);
  await button(page, "Edit").click();
  await expect(button(page, "Slot 1")).toHaveText("170% × 100%");
  await expect(button(page, "Slot 2")).toHaveText("230% × 100%");
  await button(page, "Split down").click();
  await expect(button(page, "Slot 2")).toHaveText("270% × 50%");
  await divider(page, "slots 1 to 2 and slot 3").press("ArrowLeft");
  await expect(button(page, "Slot 1")).toHaveText("168% × 50%");
  await expect(button(page, "Slot 3")).toHaveText("332% × 100%");

  // However small the slots get, no size is cut off, and it can still be read from the tooltip.
  for (let count = 0; count < 4; count++) {
    await button(page, "Slot 1").click();
    await button(page, count % 2 ? "Split down" : "Split right").click();
    await button(page, "Slot 3").click();
    await button(page, count % 2 ? "Split right" : "Split down").click();
    const cutOff = await slots(page).evaluateAll((all) =>
      all.flatMap((slot) => {
        const outer = slot.getBoundingClientRect();
        return [...slot.querySelectorAll("span span")]
          .map((size) => size.getBoundingClientRect())
          .filter(({ width }) => width > 0)
          .filter((size) => size.left < outer.left || size.right > outer.right || size.top < outer.top || size.bottom > outer.bottom)
          .map(() => slot.textContent);
      }),
    );
    expect(cutOff).toEqual([]);
  }
  await expect(button(page, "Slot 1")).toHaveAttribute("title", /^\d+% of the width, \d+% of the height$/);
});

test("removing slots selects the next one, and the last slot stays", async ({ page }) => {
  await fakeTwitch(page);
  await openWith(page, { activeLayoutId: "built-in-1-3", layoutPicked: true }, ["mango"]);
  await button(page, "Edit").click();
  await expect(editor(page)).toContainText("A copy of “1 + 3”");
  await button(page, "Slot 2").click();
  await button(page, "Remove").click();
  await expect(slots(page)).toHaveCount(3);
  await expect(button(page, "Slot 2")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Remove").click();
  await button(page, "Remove").click();
  await expect(button(page, "Slot 1")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Remove")).toBeDisabled();
});

test("a layout can be duplicated, and deleting asks first", async ({ page }) => {
  await fakeTwitch(page);
  await openWith(page, withMine, ["mango", "apple"]);
  await button(page, "Edit").click();
  await button(page, "Duplicate").click();
  await expect(nameField(page)).toHaveValue("Mine copy");
  await expect(nameField(page)).toBeFocused();
  await expect(button(page, "Delete…")).toHaveCount(0);
  await button(page, "Save").click();
  await expect(picked(page)).toHaveText("Mine copy");

  await button(page, "Edit").click();
  await button(page, "Delete…").click();
  await expect(button(page, "Keep")).toBeFocused();
  await button(page, "Keep").click();
  await expect(button(page, "Delete…")).toBeFocused();
  await button(page, "Delete…").click();
  await button(page, "Delete").click();
  await expect(editor(page)).toHaveCount(0);
  await expect(picked(page)).toHaveText("Automatic (Side by side)");
  const options = page.getByRole("combobox", { name: "Layout" }).locator("option");
  await expect(options.filter({ hasText: /^Mine$/ })).toHaveCount(1);
  await expect(options.filter({ hasText: "Mine copy" })).toHaveCount(0);
});

test("the editor warns when the canvas is too small for the layout", async ({ page }) => {
  await page.setViewportSize({ width: 1900, height: 1000 });
  await fakeTwitch(page);
  await openWith(page, withMine, ["mango", "apple"]);
  await button(page, "Edit").click();
  const warning = editor(page).getByRole("status");
  await expect(warning).toHaveCount(0);
  await page.setViewportSize({ width: 1100, height: 1000 });
  await expect(warning).toContainText("so it will scroll");
  await page.setViewportSize({ width: 1500, height: 1000 });
  await expect(warning).toContainText("larger than they look here");
});

test("editing reloads no player and no chat", async ({ page }) => {
  const { players, chats } = await fakeTwitch(page);
  await openWith(page, withMine, ["mango", "apple"]);
  await expectOnlyPlayers(page, 2);
  const chat = page.getByRole("region", { name: "Chat", includeHidden: true });
  await expect(chat.locator("iframe")).toHaveCount(1);
  await button(page, "Edit").click();
  await expect(chat).toBeHidden();
  await button(page, "Split down").click();
  await button(page, "Hide sidebar").click();
  await button(page, "Show sidebar").click();
  await expect(slots(page)).toHaveCount(3);
  await button(page, "Save").click();
  await expect(chat).toBeVisible();
  await expectOnlyPlayers(page, 2);
  await page.waitForTimeout(500);
  expect([...players].sort()).toEqual(["apple", "mango"]);
  expect(chats).toEqual(["mango"]);
});
