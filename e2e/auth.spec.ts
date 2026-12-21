import { Page } from "@playwright/test";

import { createError, createToken } from "../src/testing/fixtures";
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

  await expect(page.getByRole("heading", { level: 1, name: "Mix" })).toBeVisible();
  await expect(page).toHaveURL("/playlists/p1?sort=title");
  expect(await storedToken(page)).toBe(NEW_TOKEN);
});

test("a refused login is explained, and the next one returns to the page they wanted", async ({
  page
}) => {
  await page.addInitScript(() => localStorage.removeItem("access_token"));
  let isRefused = true;
  await page.route(LOGIN_URL, (route) => {
    const redirectUri = new URL(route.request().url()).searchParams.get("redirect_uri");
    const answer = isRefused ? "error=access_denied" : "code=e2e-code";
    isRefused = false;
    return route.fulfill({ status: 302, headers: { location: `${redirectUri}/?${answer}` } });
  });
  await allowRefresh(page);

  await page.goto("/playlists/p1?sort=title");

  await expect(page.getByRole("alert")).toHaveText(
    "Authentication failed. Spotify refused the login. Reload the page to try again."
  );
  await expect(page).toHaveURL("/playlists/p1?sort=title");

  await page.reload();

  await expect(page.getByRole("heading", { level: 1, name: "Mix" })).toBeVisible();
  await expect(page).toHaveURL("/playlists/p1?sort=title");
});

test("a login code Spotify rejects is reported, and leaves the URL", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("access_token"));
  await page.route(LOGIN_URL, (route) => {
    const redirectUri = new URL(route.request().url()).searchParams.get("redirect_uri");
    return route.fulfill({ status: 302, headers: { location: `${redirectUri}/?code=e2e-code` } });
  });
  await page.route(TOKEN_URL, (route) =>
    route.fulfill({
      status: 400,
      json: { error: "invalid_grant", error_description: "Invalid authorization code" }
    })
  );

  await page.goto("/");

  await expect(page.getByRole("alert")).toHaveText(
    "Authentication failed. Invalid authorization code"
  );
  await expect(page).toHaveURL("/");
});

test("requests that Spotify rejects at the same time share one refresh", async ({ page }) => {
  // The user loads with the saved token. The library and the search then find it expired, and
  // their rejections are held until both have arrived.
  const rejected: string[] = [];
  const bothRejected = Promise.withResolvers<void>();
  await page.route("https://api.spotify.com/v1/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    const { authorization } = route.request().headers();
    if (pathname === "/v1/me" || authorization === `Bearer ${NEW_TOKEN}`) return route.fallback();
    rejected.push(pathname);
    if (new Set(rejected).size === 2) bothRejected.resolve();
    await bothRejected.promise;
    return route.fulfill({ status: 401, json: createError(401, "The access token expired") });
  });
  let refreshes = 0;
  await page.route(TOKEN_URL, (route) => {
    refreshes++;
    return route.fulfill({ json: createToken({ access_token: NEW_TOKEN }) });
  });

  await page.goto("/?q=ada");

  await expect(playlists(page)).toBeVisible();
  await expect(page.getByRole("main").getByRole("rowheader").first()).toBeVisible();
  expect(new Set(rejected)).toEqual(new Set(["/v1/me/playlists", "/v1/search"]));
  expect(refreshes).toBe(1);
});

test("a refresh that fails for a temporary reason keeps the session", async ({ page }) => {
  await expireToken(page);
  await page.route(TOKEN_URL, (route) =>
    route.fulfill({ status: 503, json: { error: "temporarily_unavailable" } })
  );
  const logins: string[] = [];
  await page.route(LOGIN_URL, (route) => {
    logins.push(route.request().url());
    return route.fulfill({ body: "The Spotify login" });
  });

  await page.goto("/");

  await expect(page.getByRole("alert")).toContainText("Authentication failed.");
  expect(logins).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("refresh_token"))).toBe(
    "e2e-refresh-token"
  );
});

test("the token another tab has just refreshed is used", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("expires_at", "0"));
  await expireToken(page);
  // The other tab used the refresh token first, and saved the new one.
  await page.route(TOKEN_URL, async (route) => {
    await page.evaluate((token) => {
      localStorage.setItem("access_token", token);
      localStorage.setItem("refresh_token", "other-tab-refresh-token");
      localStorage.setItem("expires_at", String(Date.now() / 1000 + 3600));
    }, NEW_TOKEN);
    return route.fulfill({ status: 400, json: { error: "invalid_grant" } });
  });

  await page.goto("/");

  await expect(playlists(page)).toBeVisible();
  expect(await storedToken(page)).toBe(NEW_TOKEN);
});
