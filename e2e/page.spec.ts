import path from "node:path";

import { expect, test } from "@playwright/test";

test("the built page loads without errors or outside requests", async ({ page, baseURL }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith("data:") && new URL(url).origin !== baseURL) problems.push(`Requested ${url}`);
  });

  await page.goto("/");

  await expect(page).toHaveTitle("Multi-stream viewer");
  await expect(page.locator("#root > main")).toBeAttached();
  await page.evaluate(() => document.fonts.load("1rem 'Geist Variable'"));
  expect(await page.evaluate(() => document.fonts.check("1rem 'Geist Variable'"))).toBe(true);
  expect(problems).toEqual([]);
});

test("the built page works under a GitHub Pages path", async ({ page }) => {
  // Serves dist/ under a sub-path only, so a root-relative URL in the build gets a 404.
  const prefix = "/multi-stream-viewer/";
  await page.route("http://pages.test/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (!pathname.startsWith(prefix)) return route.fulfill({ status: 404 });
    const file = path.join("dist", pathname.slice(prefix.length) || "index.html");
    return route.fulfill({ path: file });
  });

  await page.goto(`http://pages.test${prefix}`);

  await expect(page.locator("#root > main")).toBeAttached();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(26, 28, 32)");
});
