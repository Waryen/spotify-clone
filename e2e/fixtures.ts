import { test as base } from "@playwright/test";

export const ACCESS_TOKEN = "e2e-access-token";

export const USER = { id: "e2e-user", display_name: "E2E User" };

/**
 * End-to-end tests run against a mocked Spotify API with a pre-authenticated session
 * (docs/ARCHITECTURE.md, Testing). Every page starts with a stored token that does not
 * expire during the test, and no request reaches the real Spotify servers: tests add the
 * API routes they need with `page.route`, and anything left unmocked fails.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript((token) => {
      localStorage.setItem("access_token", token);
      localStorage.setItem("refresh_token", "e2e-refresh-token");
      localStorage.setItem("expires_at", String(Date.now() / 1000 + 3600));
    }, ACCESS_TOKEN);

    await page.route(/^https:\/\/(api|accounts)\.spotify\.com\//, (route) =>
      route.fulfill({ status: 501, json: { error: `Unmocked: ${route.request().url()}` } })
    );
    await page.route("https://api.spotify.com/v1/me", (route) => route.fulfill({ json: USER }));

    await use(page);
  }
});

export { expect } from "@playwright/test";
