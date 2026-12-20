import { type Page, type Route, test as base } from "@playwright/test";
import { getResponse } from "msw";

import { createError, createPage, createToken } from "../src/testing/fixtures";
import { handlers } from "../src/testing/handlers";

export const ACCESS_TOKEN = "e2e-access-token";
export const NEW_TOKEN = "refreshed-access-token";
export const TOKEN_URL = "https://accounts.spotify.com/api/token";

/**
 * End-to-end tests run against a mocked Spotify API with a pre-authenticated session
 * (docs/ARCHITECTURE.md, Testing). Every page starts with a stored token that does not
 * expire during the test, and no request reaches the real Spotify servers. The API answers
 * with the same handlers as in the unit tests, which a test overrides with `page.route`.
 * A call that nothing answers fails the test, even if the app handles the error.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    const unmocked: string[] = [];
    const answers: Promise<void>[] = [];

    await page.addInitScript((token) => {
      localStorage.setItem("access_token", token);
      localStorage.setItem("refresh_token", "e2e-refresh-token");
      localStorage.setItem("expires_at", String(Date.now() / 1000 + 3600));
    }, ACCESS_TOKEN);

    const answer = async (route: Route) => {
      const request = route.request();
      const response = await getResponse(
        handlers,
        new Request(request.url(), {
          method: request.method(),
          headers: request.headers(),
          body: request.postData()
        })
      );
      if (!response) {
        unmocked.push(`${request.method()} ${request.url()}`);
        return route.fulfill({ status: 501, json: createError(501, "Unmocked") });
      }
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text()
      });
    };
    await page.route(/^https:\/\/(api|accounts)\.spotify\.com\//, (route) => {
      answers.push(answer(route));
      return answers.at(-1);
    });

    await use(page);

    // A call made at the very end of the test may still be waiting for its answer.
    await Promise.all(answers);
    base.expect(unmocked, "Spotify calls with no mock").toEqual([]);
  }
});

/** The API rejects every token but the refreshed one. Returns the tokens it receives. */
export const expireToken = async (page: Page) => {
  const tokens: (string | undefined)[] = [];
  await page.route("https://api.spotify.com/v1/**", (route) => {
    const { authorization } = route.request().headers();
    tokens.push(authorization);
    return authorization === `Bearer ${NEW_TOKEN}`
      ? route.fallback()
      : route.fulfill({ status: 401, json: createError(401, "The access token expired") });
  });
  return tokens;
};

/** Lets the app refresh its token, or exchange the code of a login. */
export const allowRefresh = (page: Page) =>
  page.route(TOKEN_URL, (route) =>
    route.fulfill({ json: createToken({ access_token: NEW_TOKEN }) })
  );

/**
 * Answers with the page of a list that each request asks for. Returns the distinct offsets
 * asked for: in development, strict mode asks for the first tracks twice. `hold`
 * delays the answer to some of them, and `toBody` builds it when it is not the page itself.
 */
export const servePages = async (
  page: Page,
  url: RegExp,
  all: unknown[],
  hold: (offset: number) => Promise<void> | undefined = () => undefined,
  toBody: (page: object) => object = (page) => page
) => {
  const offsets = new Set<number>();
  await page.route(url, async (route) => {
    const { searchParams } = new URL(route.request().url());
    const offset = Number(searchParams.get("offset"));
    const end = offset + Number(searchParams.get("limit"));
    offsets.add(offset);
    await hold(offset);
    const body = toBody(createPage(all.slice(offset, end), end < all.length ? "next" : null));
    await route
      .fulfill({ json: body })
      // The app may have given up on this request.
      .catch(() => {});
  });
  return offsets;
};

/** Makes one kind of request fail, e.g. to check that an optimistic update is rolled back. */
export const failRequest = (page: Page, method: string, url: string | RegExp, status = 500) =>
  page.route(url, (route) =>
    route.request().method() === method
      ? route.fulfill({ status, json: createError(status, "Mocked failure") })
      : route.fallback()
  );

export { expect } from "@playwright/test";
