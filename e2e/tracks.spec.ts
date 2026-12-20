import { Page, Route } from "@playwright/test";

import {
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  createTrack
} from "../src/testing/fixtures";
import { expect, failRequest, test } from "./fixtures";

const ITEMS_URL = /^https:\/\/api\.spotify\.com\/v1\/playlists\/[^/]+\/items\?/;
const PLAYLISTS_URL = /^https:\/\/api\.spotify\.com\/v1\/me\/playlists\?/;

const main = (page: Page) => page.getByRole("main");
const titles = (page: Page) => main(page).getByRole("rowheader");
const playlist = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Playlists" }).getByRole("link", { name });
const fulfillTracks = (route: Route, ...names: string[]) =>
  route.fulfill({
    json: createPage(names.map((name) => createPlaylistItem(createTrack({ name }))))
  });

for (const colorScheme of ["light", "dark"] as const) {
  test(`a selected playlist shows its details and tracks in the ${colorScheme} theme`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await playlist(page, "Mix").press("Enter");

    await expect(main(page).getByRole("heading", { level: 1, name: "Mix" })).toBeVisible();
    await expect(main(page)).toContainText("Description of p1");
    await expect(main(page)).toContainText("Ada · 3 tracks");
    await expect(main(page).locator("img").first()).toBeVisible();
    const rows = main(page).getByRole("table", { name: "Tracks of Mix" }).getByRole("row");
    await expect(rows).toHaveText([
      "#TitleArtistAlbumDuration",
      "1First trackAda, GraceAlbum3:00",
      "2Second trackGraceAlbum3:00",
      "3Third trackAda, GraceAnother album3:00"
    ]);
    await expect(rows.nth(1).locator("img")).toBeVisible();
    // The third track has no cover.
    await expect(rows.nth(3).locator("svg")).toBeVisible();
  });
}

test("every track is listed, beyond the first 100", async ({ page }) => {
  const all = Array.from({ length: 101 }, (_, i) =>
    createPlaylistItem(createTrack({ id: `t${i}`, name: `Track ${100 - i}` }))
  );
  await page.route(ITEMS_URL, (route) => {
    const { searchParams } = new URL(route.request().url());
    const offset = Number(searchParams.get("offset"));
    const end = offset + Number(searchParams.get("limit"));
    return route.fulfill({
      json: createPage(all.slice(offset, end), end < all.length ? "next" : null)
    });
  });

  await page.goto("/playlists/p1");

  await expect(titles(page)).toHaveText(all.map((_, i) => `Track ${100 - i}`));
});

test("only the tracks of the last selected playlist are shown", async ({ page }) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(ITEMS_URL, async (route) => {
    if (route.request().url().includes("/p2/")) return fulfillTracks(route, "Track of Focus");
    await promise;
    // The app may have given up on this request.
    await fulfillTracks(route, "Track of Mix").catch(() => {});
  });
  await page.goto("/");

  await playlist(page, "Mix").click();
  await expect(main(page).getByRole("status")).toContainText("Loading the tracks");
  await expect(main(page).getByRole("status").locator("[aria-hidden=true]").first()).toBeVisible();
  await playlist(page, "Focus").click();
  await expect(titles(page)).toHaveText(["Track of Focus"]);
  resolve();

  await expect(main(page).getByRole("heading", { level: 1, name: "Focus" })).toBeVisible();
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(titles(page)).toHaveText(["Track of Focus"]);
});

test("an empty playlist invites to search for tracks", async ({ page }) => {
  await page.route(ITEMS_URL, (route) => fulfillTracks(route));

  await page.goto("/playlists/p1");

  await expect(main(page)).toContainText(/no tracks.*search for tracks/i);
});

test("tracks that fail to load can be loaded again with the keyboard", async ({ page }) => {
  await failRequest(page, "GET", ITEMS_URL);
  await page.goto("/playlists/p1");
  await expect(main(page)).toContainText("The tracks could not be loaded.");
  await expect(page.getByRole("region", { name: /notifications/i })).toContainText(
    "Could not load the tracks"
  );

  await page.unroute(ITEMS_URL);
  await main(page).getByRole("button", { name: "Try again" }).press("Enter");

  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
});

test("a followed playlist whose tracks Spotify denies links to Spotify", async ({ page }) => {
  await page.route(PLAYLISTS_URL, (route) =>
    route.fulfill({
      json: createPage([
        createPlaylistResponse({
          id: "p9",
          name: "Followed",
          // Spotify does not give the track count of such a playlist either.
          items: undefined,
          owner: { id: "user-2", display_name: "Grace" }
        })
      ])
    })
  );
  await failRequest(page, "GET", ITEMS_URL, 403);

  await page.goto("/playlists/p9");

  await expect(main(page)).toContainText("Grace");
  await expect(main(page)).not.toContainText("0 tracks");
  await expect(main(page).getByRole("alert")).toContainText("does not give access to the tracks");
  await expect(main(page).getByRole("link", { name: "Open in Spotify" })).toHaveAttribute(
    "href",
    "https://open.spotify.com/playlist/p9"
  );
});

test("a playlist that is not in the library is not found", async ({ page }) => {
  await page.goto("/playlists/unknown");

  await expect(
    main(page).getByRole("heading", { level: 1, name: "Playlist not found" })
  ).toBeVisible();
});
