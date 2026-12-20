import { Page } from "@playwright/test";

import { expect, test, USER } from "./fixtures";

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const NEW_TOKEN = "refreshed-access-token";

const heading = (page: Page) => page.getByRole("heading", { level: 1, name: "Spotify Clone" });
const storedToken = (page: Page) => page.evaluate(() => localStorage.getItem("access_token"));

/** Accepts only the refreshed token. Returns the tokens the API received. */
const expireToken = async (page: Page) => {
  const tokens: (string | undefined)[] = [];
  await page.route("https://api.spotify.com/v1/me", (route) => {
    const { authorization } = route.request().headers();
    tokens.push(authorization);
    return authorization === `Bearer ${NEW_TOKEN}`
      ? route.fulfill({ json: USER })
      : route.fulfill({
          status: 401,
          json: { error: { status: 401, message: "The access token expired" } }
        });
  });
  return tokens;
};

const allowRefresh = (page: Page) =>
  page.route(TOKEN_URL, (route) =>
    route.fulfill({ json: { access_token: NEW_TOKEN, expires_in: 3600 } })
  );

test("a token Spotify rejects is refreshed and the request retried", async ({ page }) => {
  const tokens = await expireToken(page);
  await allowRefresh(page);

  await page.goto("/");

  await expect(heading(page)).toBeVisible();
  expect(tokens).toEqual(["Bearer e2e-access-token", `Bearer ${NEW_TOKEN}`]);
  expect(await storedToken(page)).toBe(NEW_TOKEN);
});

test("a saved token that has expired is refreshed before it is used", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("expires_at", "0"));
  const tokens = await expireToken(page);
  await allowRefresh(page);

  await page.goto("/");

  await expect(heading(page)).toBeVisible();
  expect(tokens).toEqual([`Bearer ${NEW_TOKEN}`]);
});

test("the user logs in again when the token cannot be refreshed", async ({ page }) => {
  await expireToken(page);
  await page.route(TOKEN_URL, (route) =>
    route.fulfill({ status: 400, json: { error: "invalid_grant" } })
  );
  const login = page.waitForRequest(/^https:\/\/accounts\.spotify\.com\/authorize\?/);

  await page.goto("/");

  const { searchParams } = new URL((await login).url());
  expect(searchParams.get("response_type")).toBe("code");
  expect(searchParams.get("scope")).toContain("playlist-read-private playlist-modify-private");
});

test("the user returns to the page they wanted after logging in", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("access_token"));
  await page.route(/^https:\/\/accounts\.spotify\.com\/authorize\?/, (route) => {
    const redirectUri = new URL(route.request().url()).searchParams.get("redirect_uri");
    return route.fulfill({ status: 302, headers: { location: `${redirectUri}/?code=e2e-code` } });
  });
  await page.route(TOKEN_URL, (route) =>
    route.fulfill({
      json: { access_token: NEW_TOKEN, refresh_token: "new-refresh", expires_in: 3600 }
    })
  );

  await page.goto("/playlists/p1?sort=title");

  await expect(page.getByRole("heading", { level: 1, name: "Playlist" })).toBeVisible();
  await expect(page).toHaveURL("/playlists/p1?sort=title");
  expect(await storedToken(page)).toBe(NEW_TOKEN);
});
