import { createTrack, createTracks } from "../src/testing/fixtures";
import { expect, test } from "./fixtures";

const ADD = "POST /playlists/p1/items";
const [NEW, OTHER] = [createTrack("New one"), createTrack("Other one")];

// The search finds a track of Mix and two others.
test.beforeEach(({ spotify }) => {
  spotify.results = [spotify.results[0], NEW, OTHER];
});

test("a result is added to the selected playlist with the keyboard @themes", async ({
  page,
  app
}) => {
  await page.goto("/?q=ada");
  await expect(app.main).toContainText("Select a playlist in your library to add tracks to it.");
  await expect(app.titles).toHaveText(["First track", "New one", "Other one"]);
  await expect(app.button(/^Add/)).toHaveCount(0);

  await app.links.first().press("Enter");
  await expect(page).toHaveURL("/playlists/p1?q=ada");
  await expect(app.main).toContainText("Adding to Mix");
  await expect(app.main.getByRole("row", { name: "First track" })).toContainText("Added");
  await expect(app.button(/^Add/)).toHaveCount(2);

  await app.button("Add New one").press("Enter");

  await expect(app.button(/^Add/)).toHaveCount(1);
  // The focus stays where the button was.
  const row = app.main.getByRole("row", { name: "New one" });
  await expect(row.getByText("Added")).toBeFocused();
  await expect(app.links.first()).toContainText("4 tracks");
  await expect(app.toasts).toContainText("Added to Mix");
  await expect(app.button("Add Other one")).toBeEnabled();

  await app.search("");
  await expect(app.titles).toHaveText(["First track", "Second track", "Third track", "New one"]);
});

test("an addition that Spotify rejects is rolled back, and only that one", async ({
  page,
  spotify,
  app
}) => {
  const reject = await spotify.intercept(ADD, { status: 500, held: true, once: true });
  await page.goto("/playlists/p1?q=ada");

  await app.button("Add New one").click();
  await app.button("Add Other one").click();
  await expect(app.main.getByText("Added", { exact: true })).toHaveCount(3);
  await expect(app.links.first()).toContainText("5 tracks");
  await expect(app.toasts).toContainText("Added to Mix");
  reject();

  await expect(app.button("Add New one")).toBeEnabled();
  await expect(app.toasts).toContainText("Could not add “New one” to Mix");
  await expect(app.main.getByText("Added", { exact: true })).toHaveCount(2);
  await expect(app.links.first()).toContainText("4 tracks");
});

test("the rest of the playlist loads without a scroll before results can be added", async ({
  page,
  spotify,
  app
}) => {
  spotify.items.p1 = [...createTracks(250), OTHER];
  const answerLast = await spotify.intercept("GET /playlists/p1/items?offset=200", { held: true });
  await page.goto("/playlists/p1?q=ada");

  await expect(
    app.status.filter({ hasText: "Loading the tracks of Mix before results can be added…" })
  ).toBeVisible();
  await expect.poll(() => spotify.offsets("GET /playlists/p1/items")).toEqual([0, 100, 200]);
  await expect(app.button("Add New one")).toBeDisabled();
  answerLast();

  await expect(app.button("Add New one")).toBeEnabled();
  await expect(app.main.getByRole("row", { name: "Other one" })).toContainText("Added");
  await expect(app.status).toHaveCount(0);
});

test("a page of the playlist that fails to load can be loaded again", async ({
  page,
  spotify,
  app
}) => {
  spotify.items.p1 = createTracks(101);
  const recover = await spotify.intercept("GET /playlists/p1/items?offset=100", { status: 500 });
  await page.goto("/playlists/p1?q=ada");

  await expect(app.main).toContainText("The tracks of Mix could not be loaded.");
  await expect(app.main).not.toContainText("Adding to Mix");
  await expect(app.button("Add New one")).toBeDisabled();

  recover();
  await app.button("Try again").press("Enter");

  await expect(app.main).toContainText("Adding to Mix");
  await expect(app.button("Add New one")).toBeEnabled();
});

test("selecting another playlist during a search leaves it to show that playlist", async ({
  page,
  app
}) => {
  await page.goto("/playlists/p1?q=ada");
  await expect(app.button("Add New one")).toBeEnabled();

  await app.links.nth(1).click();

  await expect(page).toHaveURL("/playlists/p2");
  await expect(app.heading).toHaveText("Focus");
});
