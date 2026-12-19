import { defineConfig, devices } from "@playwright/test";

// The same address as the dev server in vite.config.ts.
const baseURL = "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    // Optional: use an already installed Chromium instead of `npx playwright install`.
    launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH || undefined }
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev",
    url: baseURL,
    // Refreshing a token and logging in need a client ID. Spotify is mocked, so any value works.
    env: { VITE_SPOTIFY_CLIENT_ID: "e2e-client-id" },
    reuseExistingServer: !process.env.CI
  }
});
