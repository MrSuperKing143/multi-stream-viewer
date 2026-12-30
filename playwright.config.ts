import { defineConfig, devices } from "@playwright/test";

// Not Vite's default port, so a preview the owner has open is never tested by mistake.
const url = "http://localhost:4319";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: url,
    trace: "retain-on-failure",
    // Playwright hides scrollbars, but the owner's browser shows them, and they take up space.
    launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
  },
  webServer: {
    // Vite otherwise refuses to start while the owner has a preview open.
    command: "npx vite preview --port 4319 --strictPort --bypass-lock",
    url,
  },
});
