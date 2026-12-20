import { Page } from "@playwright/test";

import {
  ACCESS_TOKEN,
  allowRefresh,
  expect,
  expireToken,
  NEW_TOKEN,
  test,
  TOKEN_URL
} from "./fixtures";

const LOGIN_URL = /^https:\/\/accounts\.spotify\.com\/authorize\?/;

const heading = (page: Page) => page.getByRole("heading", { level: 1, name: "Spotify Clone" });
/** The app loads the user, then the playlists. */
const playlists = (page: Page) => page.getByRole("navigation", { name: "Playlists" });
const storedToken = (page: Page) => page.evaluate(() => localStorage.getItem("access_token"));

test("a token Spotify rejects is refreshed and the request retried", async ({ page }) => {
  const tokens = await expireToken(page);
  await allowRefresh(page);

  await page.goto("/");

  await expect(heading(page)).toBeVisible();
  await expect(playlists(page)).toBeVisible();
  expect(tokens).toEqual([ACCESS_TOKEN, NEW_TOKEN, NEW_TOKEN].map((token) => `Bearer ${token}`));
  expect(await storedToken(page)).toBe(NEW_TOKEN);
});

test("a saved token that has expired is refreshed before it is used", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("expires_at", "0"));
  const tokens = await expireToken(page);
  await allowRefresh(page);

  await page.goto("/");

  await expect(heading(page)).toBeVisible();
  await expect(playlists(page)).toBeVisible();
  expect(tokens).toEqual([NEW_TOKEN, NEW_TOKEN].map((token) => `Bearer ${token}`));
});

test("the user logs in again when the token cannot be refreshed", async ({ page }) => {
  await expireToken(page);
  await page.route(TOKEN_URL, (route) =>
    route.fulfill({ status: 400, json: { error: "invalid_grant" } })
  );
  await page.route(LOGIN_URL, (route) => route.fulfill({ body: "The Spotify login" }));
  const login = page.waitForRequest(LOGIN_URL);

  await page.goto("/");

  const { searchParams } = new URL((await login).url());
  expect(searchParams.get("response_type")).toBe("code");
  expect(searchParams.get("scope")).toContain("playlist-read-private playlist-modify-private");
});

test("the user returns to the page they wanted after logging in", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("access_token"));
  await page.route(LOGIN_URL, (route) => {
    const redirectUri = new URL(route.request().url()).searchParams.get("redirect_uri");
    return route.fulfill({ status: 302, headers: { location: `${redirectUri}/?code=e2e-code` } });
  });
  await allowRefresh(page);

  await page.goto("/playlists/p1?sort=title");

  await expect(page.getByRole("heading", { level: 1, name: "Playlist" })).toBeVisible();
  await expect(page).toHaveURL("/playlists/p1?sort=title");
  expect(await storedToken(page)).toBe(NEW_TOKEN);
});
