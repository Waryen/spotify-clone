import { createTrack, createTracks } from "../src/testing/fixtures";
import { expect, test } from "./fixtures";

test("a search shows its results, also after a reload @themes", async ({ page, app }) => {
  await page.goto("/");
  await app.search("ada");
  await expect(page).toHaveURL("/?q=ada");

  const expectResults = async () => {
    await expect(app.heading).toHaveText("Results for “ada”");
    await expect(app.table).toHaveAccessibleName("Results for “ada”");
    await expect(app.table.getByRole("row")).toHaveText([
      "#TitleArtistAlbumDuration",
      "1First trackAda, GraceAlbum3:00",
      "2Second trackGraceAlbum3:00",
      "3Third trackAda, GraceAnother album3:00"
    ]);
    await expect(app.table.locator("img").first()).toBeVisible();
  };
  await expectResults();
  await page.reload();
  await expectResults();
});

test("the results load page by page with the keyboard, until there are none left", async ({
  page,
  spotify,
  app
}) => {
  spotify.results = createTracks(25);
  const answerThird = await spotify.intercept("GET /search?offset=20", { held: true });
  await page.goto("/?q=ada");
  await expect(app.titles.first()).toHaveText("Track 25");

  await app.main.getByRole("region", { name: "Results for “ada”" }).focus();
  await expect(async () => {
    await page.keyboard.press("End");
    expect(spotify.offsets("GET /search")).toEqual([0, 10, 20]);
  }).toPass();
  await expect(app.status.filter({ hasText: "Loading more results" })).toBeVisible();
  await expect(app.main.locator(".animate-pulse").first()).toBeVisible();
  await expect(app.table).toHaveAttribute("aria-rowcount", "21");
  answerThird();

  await expect(app.table).toHaveAttribute("aria-rowcount", "26");
  await page.keyboard.press("End");
  await expect(app.titles.last()).toHaveText("Track 1");
  await expect(app.status).toHaveCount(0);
  expect(spotify.offsets("GET /search")).toEqual([0, 10, 20]);
});

test("only the results of the last search are shown", async ({ page, spotify, app }) => {
  const answerOld = await spotify.intercept("GET /search?q=old", { held: true });
  await page.goto("/");

  await app.search("old");
  await expect(app.status.filter({ hasText: "Loading the results" })).toBeVisible();
  spotify.results = [createTrack("New")];
  await app.search("new");
  await expect(app.titles).toHaveText(["New"]);
  spotify.results = [createTrack("Old")];
  answerOld();

  // Long enough for the late results to be shown, if they were.
  await page.waitForTimeout(300);
  await expect(app.titles).toHaveText(["New"]);
});

test("a search keeps the playlist selected, and an empty one shows its tracks", async ({
  page,
  spotify,
  app
}) => {
  spotify.results = [createTrack("Found")];
  await page.goto("/playlists/p1");
  await expect(app.titles).toHaveCount(3);

  await app.search("ada");
  await expect(app.titles).toHaveText(["Found"]);
  await expect(app.links.first()).toHaveAttribute("aria-current", "page");

  await app.search("");
  await expect(app.heading).toHaveText("Mix");
  await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);
  await expect(app.links.first()).toHaveAttribute("aria-current", "page");
});

test("a search without results says so, even with a very long query", async ({
  page,
  spotify,
  app
}) => {
  spotify.results = [];
  const query = "x".repeat(300);

  await page.goto(`/?q=${query}`);

  await expect(app.main).toContainText(`No tracks match “${query}”.`);
  expect(await app.main.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
});

test("results that fail to load can be loaded again with the keyboard", async ({
  page,
  spotify,
  app
}) => {
  spotify.results = createTracks(15);
  let recover = await spotify.intercept("GET /search", { status: 500 });
  await page.goto("/?q=ada");
  await expect(app.main).toContainText("The results could not be loaded.");
  await expect(app.toasts).toContainText("Could not load the results");

  recover();
  recover = await spotify.intercept("GET /search?offset=10", { status: 500 });
  await app.button("Try again").press("Enter");
  await expect(app.titles).toHaveCount(10);
  await app.titles.last().scrollIntoViewIfNeeded();
  await expect(app.main).toContainText("More results could not be loaded.");
  await expect(app.titles).toHaveCount(10);

  recover();
  await app.button("Try again").press("Enter");
  await expect(app.titles).toHaveCount(15);
});
