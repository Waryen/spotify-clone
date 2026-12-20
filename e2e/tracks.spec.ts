import { Page, Route } from "@playwright/test";

import {
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  createTrack
} from "../src/testing/fixtures";
import { expect, failRequest, servePages, test } from "./fixtures";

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

const items = (count: number, name = "Track") =>
  Array.from({ length: count }, (_, i) =>
    createPlaylistItem(createTrack({ id: `t${i}`, name: `${name} ${count - i}` }))
  );
const EPISODE = createPlaylistItem({ type: "episode" });

for (const colorScheme of ["light", "dark"] as const) {
  test(`the tracks load page by page with the keyboard in the ${colorScheme} theme`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    const all = items(250);
    // Left out of the table, but counted by Spotify.
    all[10] = EPISODE;
    const second = Promise.withResolvers<void>();
    const offsets = await servePages(page, ITEMS_URL, all, (offset) =>
      offset === 100 ? second.promise : undefined
    );
    const rows = main(page).getByRole("row");

    await page.goto("/playlists/p1");
    await expect(titles(page)).toHaveCount(99);
    // Long enough for the next page to be asked for, if it were.
    await page.waitForTimeout(300);
    expect([...offsets]).toEqual([0]);

    await main(page).getByRole("region", { name: "Tracks of Mix" }).focus();
    await page.keyboard.press("End");
    await expect(main(page).getByRole("status")).toHaveText("Loading more tracks");
    await expect(main(page).locator(".animate-pulse").first()).toBeVisible();
    await expect(titles(page)).toHaveCount(99);
    second.resolve();
    await expect(titles(page)).toHaveCount(199);

    await page.keyboard.press("End");
    await expect(titles(page)).toHaveCount(249);
    await expect(main(page).getByRole("status")).toHaveCount(0);
    expect([...offsets]).toEqual([0, 100, 200]);
    const expected = Array.from({ length: 250 }, (_, i) => `Track ${250 - i}`);
    expected.splice(10, 1);
    await expect(titles(page)).toHaveText(expected);
    await expect(rows.last()).toHaveText(/^249Track 1Ada/);
    await expect(main(page)).toContainText("Ada · 3 tracks");
  });
}

test("pages that do not fill the view are completed without scrolling", async ({ page }) => {
  // Two pages with nothing to show, then one with a single track, then the last one.
  const all = [...Array(299).fill(EPISODE), ...items(2)];
  const offsets = await servePages(page, ITEMS_URL, all);

  await page.goto("/playlists/p1");

  await expect(titles(page)).toHaveText(["Track 2", "Track 1"]);
  expect([...offsets]).toEqual([0, 100, 200, 300]);
});

test("a next page that fails keeps the tracks, and can be loaded again", async ({ page }) => {
  const all = items(101);
  await servePages(page, ITEMS_URL, all);
  await page.goto("/playlists/p1");
  await expect(titles(page)).toHaveCount(100);
  await failRequest(page, "GET", ITEMS_URL);

  await titles(page).last().scrollIntoViewIfNeeded();
  await expect(main(page)).toContainText("More tracks could not be loaded.");
  await expect(titles(page)).toHaveCount(100);

  const offsets = await servePages(page, ITEMS_URL, all);
  await main(page).getByRole("button", { name: "Try again" }).press("Enter");

  await expect(titles(page)).toHaveCount(101);
  expect([...offsets]).toEqual([100]);
});

test("a page that is still loading is not added to the next playlist", async ({ page }) => {
  const late = Promise.withResolvers<void>();
  const offsets = await servePages(page, /\/playlists\/p1\/items\?/, items(101), (offset) =>
    offset === 100 ? late.promise : undefined
  );
  await page.goto("/playlists/p1");
  await expect(titles(page)).toHaveCount(100);
  await titles(page).last().scrollIntoViewIfNeeded();
  await expect.poll(() => [...offsets]).toEqual([0, 100]);

  await playlist(page, "Focus").click();
  await expect(titles(page)).toHaveCount(3);
  late.resolve();

  // Long enough for the late page to be added, if it were.
  await page.waitForTimeout(300);
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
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
