import { Page } from "@playwright/test";

import {
  ACCESS_TOKEN,
  allowRefresh,
  expect,
  expireToken,
  failRequest,
  NEW_TOKEN,
  test
} from "./fixtures";

const ITEMS_URL = "https://api.spotify.com/v1/playlists/p1/items";

const callSpotify = (page: Page, method: string, token: string) =>
  page.evaluate(
    async ({ url, method, token }) => {
      const headers = { Authorization: `Bearer ${token}` };
      return (await fetch(url, { method, headers })).status;
    },
    { url: ITEMS_URL, method, token }
  );

test("an expired token is rejected on every API call until it is refreshed", async ({ page }) => {
  await page.goto("/");
  // The app has made all its own calls.
  await expect(page.getByRole("navigation", { name: "Playlists" })).toBeVisible();
  const tokens = await expireToken(page);
  await allowRefresh(page);

  expect(await callSpotify(page, "GET", ACCESS_TOKEN)).toBe(401);
  expect(await callSpotify(page, "GET", NEW_TOKEN)).toBe(200);
  expect(tokens).toEqual([`Bearer ${ACCESS_TOKEN}`, `Bearer ${NEW_TOKEN}`]);
});

test("a mutation can fail while the reads of the same URL succeed", async ({ page }) => {
  await page.goto("/");
  await failRequest(page, "DELETE", ITEMS_URL);

  expect(await callSpotify(page, "DELETE", ACCESS_TOKEN)).toBe(500);
  expect(await callSpotify(page, "GET", ACCESS_TOKEN)).toBe(200);
});
