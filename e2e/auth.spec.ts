import { type Page } from "@playwright/test";

import { ACCESS_TOKEN, expect, test } from "./fixtures";

const NEW_TOKEN = "refreshed-access-token";
const TOKEN_URL = "https://accounts.spotify.com/api/token";
const LOGIN_URL = /^https:\/\/accounts\.spotify\.com\/authorize\?/;

const stored = (page: Page, key: string) => page.evaluate((key) => localStorage.getItem(key), key);
/** What a page starts with in its storage, instead of a valid token. */
const store = (page: Page, key: string, value: string) =>
  page.addInitScript(([key, value]) => localStorage.setItem(key, value), [key, value]);

/** Answers a refresh, or the code of a login. */
const answerToken = (page: Page, status = 200, json: object = { access_token: NEW_TOKEN }) =>
  page.route(TOKEN_URL, (route) =>
    route.fulfill({ status, json: { refresh_token: "new-refresh", expires_in: 3600, ...json } })
  );

/** Redirects each login to the app, with the next of `answers`. */
const answerLogins = (page: Page, ...answers: string[]) =>
  page.route(LOGIN_URL, (route) => {
    const redirectUri = new URL(route.request().url()).searchParams.get("redirect_uri");
    const location = `${redirectUri}/?${answers.shift()}`;
    return route.fulfill({ status: 302, headers: { location } });
  });

/** The tokens the app sends to the API. */
const recordTokens = (page: Page) => {
  const tokens: string[] = [];
  page.on("request", (request) => {
    const { authorization } = request.headers();
    if (request.url().includes("//api.")) tokens.push(authorization.replace("Bearer ", ""));
  });
  return tokens;
};

test("a token Spotify rejects is refreshed and the request retried", async ({
  page,
  spotify,
  app
}) => {
  spotify.accessToken = NEW_TOKEN;
  await answerToken(page);
  const tokens = recordTokens(page);

  await page.goto("/");

  await expect(app.links).toHaveCount(2);
  expect(tokens).toEqual([ACCESS_TOKEN, NEW_TOKEN, NEW_TOKEN]);
  expect(await stored(page, "access_token")).toBe(NEW_TOKEN);
});

test("a saved token that has expired is refreshed before it is used", async ({ page, app }) => {
  await store(page, "expires_at", "0");
  await answerToken(page);
  const tokens = recordTokens(page);

  await page.goto("/");

  await expect(app.links).toHaveCount(2);
  expect(tokens).toEqual([NEW_TOKEN, NEW_TOKEN]);
});

test("the user logs in again when the token cannot be refreshed", async ({ page, spotify }) => {
  spotify.accessToken = NEW_TOKEN;
  await answerToken(page, 400, { error: "invalid_grant" });
  await page.route(LOGIN_URL, (route) => route.fulfill({ body: "The Spotify login" }));

  await page.goto("/");
  await page.waitForURL(LOGIN_URL);

  const { searchParams } = new URL(page.url());
  expect(searchParams.get("response_type")).toBe("code");
  expect(searchParams.get("scope")).toContain("playlist-read-private playlist-modify-private");
});

test("a refused login is explained, and the next one returns to the page they wanted", async ({
  page,
  app
}) => {
  await store(page, "access_token", "");
  await answerLogins(page, "error=access_denied", "code=e2e-code");
  await answerToken(page);

  await page.goto("/playlists/p1?sort=title");

  await expect(page.getByRole("alert")).toHaveText(
    "Authentication failed. Spotify refused the login. Reload the page to try again."
  );
  await expect(page).toHaveURL("/playlists/p1?sort=title");

  await page.reload();

  await expect(app.heading).toHaveText("Mix");
  await expect(page).toHaveURL("/playlists/p1?sort=title");
  expect(await stored(page, "access_token")).toBe(NEW_TOKEN);
});

test("a login code Spotify rejects is reported, and leaves the URL", async ({ page }) => {
  await store(page, "access_token", "");
  await answerLogins(page, "code=e2e-code");
  await answerToken(page, 400, {
    error: "invalid_grant",
    error_description: "Invalid authorization code"
  });

  await page.goto("/");

  await expect(page.getByRole("alert")).toHaveText(
    "Authentication failed. Invalid authorization code"
  );
  await expect(page).toHaveURL("/");
});

test("requests that Spotify rejects at the same time share one refresh", async ({
  page,
  spotify,
  app
}) => {
  const calls = ["GET /me/playlists", "GET /search"];
  const rejections = await Promise.all(
    calls.map((call) => spotify.intercept(call, { status: 401, held: true }))
  );
  await answerToken(page);
  let refreshes = 0;
  page.on("request", (request) => (refreshes += Number(request.url() === TOKEN_URL)));

  await page.goto("/?q=ada");
  for (const call of calls) await expect.poll(() => spotify.offsets(call)).toEqual([0]);
  for (const reject of rejections) reject();

  await expect(app.links).toHaveCount(2);
  await expect(app.titles).toHaveCount(3);
  expect(refreshes).toBe(1);
});

test("a refresh that fails for a temporary reason keeps the session", async ({ page, spotify }) => {
  spotify.accessToken = NEW_TOKEN;
  await answerToken(page, 503, { error: "temporarily_unavailable" });

  await page.goto("/");

  // On the page of the app still, not on the login.
  await expect(page.getByRole("alert")).toContainText("Authentication failed.");
  await expect(page).toHaveURL("/");
  expect(await stored(page, "refresh_token")).toBe("e2e-refresh-token");
});

test("the token another tab has just refreshed is used", async ({ page, spotify, app }) => {
  await store(page, "expires_at", "0");
  spotify.accessToken = NEW_TOKEN;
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

  await expect(app.links).toHaveCount(2);
  expect(await stored(page, "access_token")).toBe(NEW_TOKEN);
});
