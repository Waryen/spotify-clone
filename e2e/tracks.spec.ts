import { createPlaylist, createTrack, createTracks, STRANGER } from "../src/testing/fixtures";
import { expect, test } from "./fixtures";

const ITEMS = "GET /playlists/p1/items";
const EPISODE = { type: "episode" } as const;

test("a selected playlist shows its details and tracks @themes", async ({ page, app }) => {
  await page.goto("/");
  await app.links.first().press("Enter");

  await expect(app.heading).toHaveText("Mix");
  await expect(app.main).toContainText("Description of Mix");
  await expect(app.main).toContainText("Ada · 3 tracks");
  await expect(app.main.locator("img").first()).toBeVisible();
  await expect(app.table).toHaveAccessibleName("Tracks of Mix");
  const rows = app.table.getByRole("row");
  // Mix is mine, so each track can be removed from it.
  await expect(rows).toHaveText([
    "#TitleArtistAlbumDurationRemoveMore options",
    "1First trackAda, GraceAlbum3:00Remove",
    "2Second trackGraceAlbum3:00Remove",
    "3Third trackAda, GraceAnother album3:00Remove"
  ]);
  await expect(rows.nth(1).locator("img")).toBeVisible();
  // The third track has no cover.
  await expect(rows.nth(3).getByRole("rowheader").locator("svg")).toBeVisible();
});

test("the tracks load page after page in the background @themes", async ({
  page,
  spotify,
  app
}) => {
  spotify.items.p1 = createTracks(250);
  // Left out of the table, but counted by Spotify.
  spotify.items.p1[10] = EPISODE;
  const answerSecond = await spotify.intercept(`${ITEMS}?offset=100`, { held: true });

  await page.goto("/playlists/p1");
  await expect(app.table).toHaveAttribute("aria-rowcount", "100");
  // Without scrolling.
  await expect(app.status.filter({ hasText: "Loading more tracks" })).toBeVisible();
  await expect(app.main.locator(".animate-pulse").first()).toBeAttached();
  answerSecond();

  await expect(app.table).toHaveAttribute("aria-rowcount", "250");
  await expect(app.status).toHaveCount(0);
  await expect(app.main).toContainText("Ada · 250 tracks");
  expect(spotify.offsets(ITEMS)).toEqual([0, 100, 200]);
});

for (const [screen, viewport] of [
  ["large", { width: 1280, height: 800 }],
  // The page scrolls, not its main area.
  ["small", { width: 390, height: 844 }]
] as const) {
  test(`a long playlist only has the tracks near the view in the page, on a ${screen} screen`, async ({
    page,
    spotify,
    app
  }) => {
    await page.setViewportSize(viewport);
    spotify.items.p1 = createTracks(2000);
    const rows = app.table.getByRole("row");
    const region = app.main.getByRole("region", { name: "Tracks of Mix" });
    await page.goto("/playlists/p1");
    await expect(rows.nth(1)).toHaveText(/^1Track 2000Ada/);
    await expect(app.table).toHaveAttribute("aria-rowcount", "2001");

    await region.focus();
    await page.keyboard.press("End");
    await expect(rows.last()).toHaveText(/^2000Track 1Ada/);
    await expect(rows.last()).toBeInViewport();
    await expect(rows.last()).toHaveAttribute("aria-rowindex", "2001");
    // The rows in the page are the last ones, in order.
    const count = await app.titles.count();
    expect(count).toBeLessThan(60);
    await expect(app.titles).toHaveText(createTracks(count).map(({ name }) => name));

    if (screen === "small") {
      // The table is wider than the screen, and scrolls sideways with the keyboard.
      await page.keyboard.press("ArrowRight");
      await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    }

    await page.keyboard.press("Home");
    await expect(rows.nth(1)).toHaveText(/^1Track 2000Ada/);
    await expect(rows.nth(1)).toBeInViewport();
    expect(await app.titles.count()).toBeLessThan(60);
  });
}

test("pages that do not fill the view are completed without scrolling", async ({
  page,
  spotify,
  app
}) => {
  // Two pages with nothing to show, then one with a single track, then the last one.
  spotify.items.p1 = [...Array(299).fill(EPISODE), ...createTracks(2)];

  await page.goto("/playlists/p1");

  await expect(app.titles).toHaveText(["Track 2", "Track 1"]);
  expect(spotify.offsets(ITEMS)).toEqual([0, 100, 200, 300]);
});

for (const [offset, status] of [
  [0, "Loading the tracks"],
  [100, "Loading more tracks"]
] as const) {
  test(`only the tracks of the last selected playlist are shown, not a late page at ${offset}`, async ({
    page,
    spotify,
    app
  }) => {
    spotify.items.p1 = createTracks(101);
    const answerLate = await spotify.intercept(`${ITEMS}?offset=${offset}`, { held: true });
    await page.goto("/playlists/p1");
    await expect(app.status.filter({ hasText: status })).toBeVisible();
    await expect(app.main.locator(".animate-pulse").first()).toBeAttached();

    await app.links.nth(1).click();
    await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);
    answerLate();

    // Long enough for the late page to be added, if it were.
    await page.waitForTimeout(300);
    await expect(app.heading).toHaveText("Focus");
    await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);
  });
}

test("tracks that fail to load can be loaded again with the keyboard", async ({
  page,
  spotify,
  app
}) => {
  const recover = await spotify.intercept(ITEMS, { status: 500 });
  await page.goto("/playlists/p1");
  await expect(app.main).toContainText("The tracks could not be loaded.");
  await expect(app.toasts).toContainText("Could not load the tracks");

  recover();
  await app.button("Try again").press("Enter");

  await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);
});

test("a followed playlist whose tracks Spotify denies links to Spotify", async ({
  page,
  spotify,
  app
}) => {
  // Spotify does not give the track count of such a playlist either.
  spotify.playlists = [createPlaylist("p1", "Followed", { items: undefined, owner: STRANGER })];
  await spotify.intercept(ITEMS, { status: 403 });

  await page.goto("/playlists/p1");

  await expect(app.main).toContainText("Grace");
  await expect(app.main).not.toContainText("0 tracks");
  await expect(app.main.getByRole("alert")).toContainText("does not give access to the tracks");
  await expect(app.main.getByRole("link", { name: "Open in Spotify" })).toHaveAttribute(
    "href",
    "https://open.spotify.com/playlist/p1"
  );
});

test("a description Spotify sends as HTML is shown as plain text", async ({
  page,
  spotify,
  app
}) => {
  const description = 'Rock &amp; roll, it&#x27;s <a href="https://example.com">here</a>';
  spotify.playlists = [createPlaylist("p1", "Mix", { description })];

  await page.goto("/playlists/p1");

  await expect(app.main).toContainText("Rock & roll, it's here");
  await expect(app.main.getByRole("link", { name: "here" })).toHaveCount(0);
});

test("a local file is listed, with no cover, among the tracks", async ({ page, spotify, app }) => {
  const localFile = createTrack("Local song", {
    uri: "spotify:local:Ada:Album:Local+song:10",
    album: { name: "Album", images: [] }
  });
  spotify.items.p1 = [localFile, createTrack("Spotify song")];

  await page.goto("/playlists/p1");

  await expect(app.titles).toHaveText(["Local song", "Spotify song"]);
  const row = app.main.getByRole("row", { name: "Local song" });
  await expect(row.getByRole("rowheader").locator("svg")).toBeVisible();
  await expect(row.locator("img")).toHaveCount(0);
});
