import { Page } from "@playwright/test";

import { PLAYLISTS } from "../src/testing/fixtures";
import { expect, test } from "./fixtures";

const API = "https://api.spotify.com/v1";

/** Calls Spotify from the page, as the app does. */
const callSpotify = (page: Page, url: string) =>
  page.evaluate(async (url) => {
    const response = await fetch(url);
    return { status: response.status, body: await response.json() };
  }, url);

test("Spotify answers with the fixtures of the unit tests", async ({ page }) => {
  await page.goto("/");

  const { status, body } = await callSpotify(page, `${API}/me/playlists?limit=50&offset=0`);

  expect(status).toBe(200);
  expect(body.items).toEqual(PLAYLISTS);
});

test("a call with no mock fails the test", async ({ page }) => {
  test.fail();
  await page.goto("/");
  // The app could swallow the error: the test has to fail anyway.
  await callSpotify(page, `${API}/unmocked`).catch(() => {});
});
