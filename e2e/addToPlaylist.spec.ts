import { Page } from "@playwright/test";

import {
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  createTrack,
  createUser,
  TRACKS
} from "../src/testing/fixtures";
import { expect, failRequest, servePages, test } from "./fixtures";

const SEARCH_URL = /^https:\/\/api\.spotify\.com\/v1\/search\?/;
const ITEMS_URL = /^https:\/\/api\.spotify\.com\/v1\/playlists\/p1\/items/;
const PLAYLISTS_URL = /^https:\/\/api\.spotify\.com\/v1\/me\/playlists\?/;

const NEW = createTrack({ id: "new-1", name: "New one" });
const OTHER = createTrack({ id: "new-2", name: "Other one" });

const main = (page: Page) => page.getByRole("main");
const results = (page: Page) => main(page).getByRole("table", { name: "Results for “ada”" });
const rowOf = (page: Page, name: string) =>
  results(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name }) });
const addButton = (page: Page, name: string) =>
  main(page).getByRole("button", { name: `Add ${name}` });
const libraryLink = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Playlists" })
    .getByRole("link", { name: new RegExp(`^${name}`) });
const toasts = (page: Page) => page.getByRole("region", { name: /notifications/i });

/** The search finds a track of Mix and two others. */
const mockSearch = (page: Page) =>
  page.route(SEARCH_URL, (route) =>
    route.fulfill({ json: { tracks: createPage([TRACKS[0], NEW, OTHER]) } })
  );

/** Mix keeps what is added to it, as Spotify would. */
const mockMix = async (page: Page) => {
  const tracks = [...TRACKS];
  await page.route(ITEMS_URL, async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const { uris } = request.postDataJSON() as { uris: string[] };
      tracks.push(...[NEW, OTHER].filter(({ uri }) => uris.includes(uri)));
      return route.fulfill({ status: 201, json: { snapshot_id: "s2" } });
    }
    return route.fulfill({ json: createPage(tracks.map(createPlaylistItem)) });
  });
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`a result is added to the selected playlist with the keyboard in the ${colorScheme} theme`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    await mockSearch(page);
    await mockMix(page);
    await page.goto("/?q=ada");

    await expect(main(page)).toContainText(
      "Select a playlist in your library to add tracks to it."
    );
    await expect(rowOf(page, "New one")).toBeVisible();
    await expect(main(page).getByRole("button", { name: /^Add/ })).toHaveCount(0);

    await libraryLink(page, "Mix").press("Enter");
    await expect(page).toHaveURL("/playlists/p1?q=ada");
    await expect(main(page)).toContainText("Adding to Mix");
    await expect(rowOf(page, "First track")).toContainText("Added");
    await expect(rowOf(page, "First track").getByRole("button")).toHaveCount(0);

    await addButton(page, "New one").focus();
    await page.keyboard.press("Enter");

    await expect(rowOf(page, "New one")).toContainText("Added");
    await expect(addButton(page, "New one")).toHaveCount(0);
    // The focus stays where the button was.
    await expect(rowOf(page, "New one").getByText("Added")).toBeFocused();
    await expect(libraryLink(page, "Mix")).toContainText("4 tracks");
    await expect(toasts(page)).toContainText("Added to Mix");
    await expect(addButton(page, "Other one")).toBeEnabled();

    await page.getByRole("searchbox", { name: "Search for tracks" }).fill("");
    await page.keyboard.press("Enter");
    const titles = main(page).getByRole("table", { name: "Tracks of Mix" }).getByRole("rowheader");
    await expect(titles).toHaveText(["First track", "Second track", "Third track", "New one"]);
  });
}

test("an addition that Spotify rejects is rolled back, and only that one", async ({ page }) => {
  await mockSearch(page);
  const failure = Promise.withResolvers<void>();
  await page.route(ITEMS_URL, async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.fallback();
    if (request.postData()?.includes(NEW.uri)) {
      await failure.promise;
      return route.fulfill({ status: 500, json: { error: { status: 500, message: "Oops" } } });
    }
    return route.fulfill({ status: 201, json: { snapshot_id: "s2" } });
  });
  await page.goto("/playlists/p1?q=ada");

  await addButton(page, "New one").click();
  await addButton(page, "Other one").click();
  await expect(rowOf(page, "New one")).toContainText("Added");
  await expect(rowOf(page, "Other one")).toContainText("Added");
  await expect(libraryLink(page, "Mix")).toContainText("5 tracks");
  await expect(toasts(page)).toContainText("Added to Mix");
  failure.resolve();

  await expect(addButton(page, "New one")).toBeEnabled();
  await expect(toasts(page)).toContainText("Could not add “New one” to Mix");
  await expect(rowOf(page, "Other one")).toContainText("Added");
  await expect(libraryLink(page, "Mix")).toContainText("4 tracks");
});

test("a failed addition gives back the button and the count", async ({ page }) => {
  await mockSearch(page);
  await failRequest(page, "POST", ITEMS_URL);
  await page.goto("/playlists/p1?q=ada");

  await addButton(page, "New one").click();

  await expect(toasts(page)).toContainText("Could not add “New one” to Mix");
  await expect(addButton(page, "New one")).toBeEnabled();
  await expect(libraryLink(page, "Mix")).toContainText("3 tracks");
});

test("the rest of the playlist loads without a scroll before results can be added", async ({
  page
}) => {
  await mockSearch(page);
  const held = Promise.withResolvers<void>();
  const all = Array.from({ length: 250 }, (_, i) =>
    createPlaylistItem(createTrack({ id: `t${i}`, name: `Track ${i}` }))
  );
  all.push(createPlaylistItem(OTHER));
  const offsets = await servePages(page, ITEMS_URL, all, (offset) =>
    offset === 200 ? held.promise : undefined
  );
  await page.goto("/playlists/p1?q=ada");

  await expect(addButton(page, "New one")).toBeDisabled();
  await expect(main(page).getByRole("status")).toHaveText(
    "Loading the tracks of Mix before results can be added…"
  );
  await expect.poll(() => [...offsets]).toEqual([0, 100, 200]);
  await expect(addButton(page, "New one")).toBeDisabled();
  held.resolve();

  await expect(addButton(page, "New one")).toBeEnabled();
  await expect(rowOf(page, "Other one")).toContainText("Added");
  await expect(main(page).getByRole("status")).toHaveCount(0);
});

test("a page of the playlist that fails to load can be loaded again", async ({ page }) => {
  await mockSearch(page);
  let failing = true;
  await page.route(ITEMS_URL, (route) => {
    const offset = new URL(route.request().url()).searchParams.get("offset");
    if (offset === "0") {
      return route.fulfill({ json: createPage(TRACKS.map(createPlaylistItem), "next") });
    }
    return failing
      ? route.fulfill({ status: 500, json: {} })
      : route.fulfill({ json: createPage([]) });
  });
  await page.goto("/playlists/p1?q=ada");

  await expect(main(page)).toContainText("The tracks of Mix could not be loaded.");
  await expect(main(page)).not.toContainText("Adding to Mix");
  await expect(addButton(page, "New one")).toBeDisabled();

  failing = false;
  await main(page).getByRole("button", { name: "Try again" }).press("Enter");

  await expect(main(page)).toContainText("Adding to Mix");
  await expect(addButton(page, "New one")).toBeEnabled();
});

test("a playlist that is neither mine nor collaborative explains why nothing can be added", async ({
  page
}) => {
  await mockSearch(page);
  await page.route(PLAYLISTS_URL, (route) =>
    route.fulfill({
      json: createPage([
        createPlaylistResponse({
          id: "p9",
          name: "Theirs",
          owner: createUser({ id: "someone-else", display_name: "Grace" })
        })
      ])
    })
  );
  await page.goto("/playlists/p9?q=ada");

  await expect(main(page)).toContainText(
    "Tracks cannot be added to Theirs: only its owner can, as it is not collaborative."
  );
  await expect(rowOf(page, "New one")).toBeVisible();
  await expect(main(page).getByRole("button", { name: /^Add/ })).toHaveCount(0);
});

test("selecting another playlist during a search leaves it to show that playlist", async ({
  page
}) => {
  await mockSearch(page);
  await page.goto("/playlists/p1?q=ada");
  await expect(addButton(page, "New one")).toBeEnabled();

  await libraryLink(page, "Focus").click();

  await expect(page).toHaveURL("/playlists/p2");
  await expect(main(page).getByRole("heading", { level: 1, name: "Focus" })).toBeVisible();
});
