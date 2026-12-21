import { type Page } from "@playwright/test";

import { createError, createPlaylistItem, createTrack } from "../src/testing/fixtures";
import { expect, servePages, test } from "./fixtures";

const ITEMS_URL = /^https:\/\/api\.spotify\.com\/v1\/playlists\/p1\/items\?/;

const main = (page: Page) => page.getByRole("main");
const header = (page: Page, name: string) => main(page).getByRole("columnheader", { name });
const sortBy = (page: Page, name: string) => main(page).getByRole("button", { name });
/** The titles of the first rows, which are in the page. */
const firstTitles = (page: Page, count: number) =>
  main(page)
    .getByRole("rowheader")
    .evaluateAll((cells, count) => cells.slice(0, count).map((cell) => cell.textContent), count);
const SORT_HINT = "The tracks can be sorted once they have all loaded.";
const COLUMNS = ["Title", "Artist", "Album", "Duration"];

/** From "Track 101" to "Track 1": more than a page. */
const items = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    createPlaylistItem(createTrack({ id: `t${i}`, name: `Track ${count - i}` }))
  );

for (const colorScheme of ["light", "dark"] as const) {
  test(`the tracks are sorted with the keyboard, as the URL keeps, in the ${colorScheme} theme`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    const last = Promise.withResolvers<void>();
    await servePages(page, ITEMS_URL, items(101), (offset) =>
      offset === 100 ? last.promise : undefined
    );
    await page.goto("/playlists/p1");
    await expect(main(page).getByRole("table")).toBeVisible();

    // The remaining pages load in the background, and the tracks cannot be sorted until then.
    await expect(main(page).getByRole("status")).toHaveText("Loading more tracks");
    for (const name of COLUMNS) await expect(sortBy(page, name)).toBeDisabled();
    // Next to the headers, in view.
    await expect(main(page).getByText(SORT_HINT)).toBeInViewport();
    last.resolve();
    await expect(main(page).getByRole("status")).toHaveCount(0);
    for (const name of COLUMNS) await expect(sortBy(page, name)).toBeEnabled();
    await expect(main(page).getByText(SORT_HINT)).toHaveCount(0);
    await expect.poll(() => firstTitles(page, 2)).toEqual(["Track 101", "Track 100"]);

    await sortBy(page, "Title").focus();
    await page.keyboard.press("Enter");
    await expect(header(page, "Title")).toHaveAttribute("aria-sort", "ascending");
    await expect(page).toHaveURL(/\/playlists\/p1\?sort=title$/);
    await expect.poll(() => firstTitles(page, 2)).toEqual(["Track 1", "Track 2"]);

    await page.keyboard.press("Space");
    await expect(header(page, "Title")).toHaveAttribute("aria-sort", "descending");
    await expect(page).toHaveURL(/\/playlists\/p1\?sort=title&order=desc$/);
    // The header shows the order, in either theme.
    await expect(sortBy(page, "Title").locator("svg")).toBeVisible();
    await expect.poll(() => firstTitles(page, 2)).toEqual(["Track 101", "Track 100"]);

    await page.reload();
    await expect(header(page, "Title")).toHaveAttribute("aria-sort", "descending");
    await expect.poll(() => firstTitles(page, 2)).toEqual(["Track 101", "Track 100"]);

    await expect(sortBy(page, "Title")).toBeEnabled();
    await sortBy(page, "Title").focus();
    await page.keyboard.press("Enter");
    await expect(header(page, "Title")).not.toHaveAttribute("aria-sort");
    await expect(page).toHaveURL(/\/playlists\/p1$/);
    await expect.poll(() => firstTitles(page, 3)).toEqual(["Track 101", "Track 100", "Track 99"]);
  });
}

test("an invalid sort in the URL shows the playlist's own order", async ({ page }) => {
  await page.goto("/playlists/p1?sort=rating&order=desc");

  await expect(main(page).getByRole("rowheader")).toHaveText([
    "First track",
    "Second track",
    "Third track"
  ]);
  for (const name of COLUMNS) {
    await expect(header(page, name)).not.toHaveAttribute("aria-sort");
  }
});

test("a page that fails to load in the background can be loaded again, to sort", async ({
  page
}) => {
  const all = items(101);
  let failed = false;
  await servePages(page, ITEMS_URL, all);
  await page.route(ITEMS_URL, (route) => {
    if (failed || !route.request().url().includes("offset=100")) return route.fallback();
    failed = true;
    return route.fulfill({ status: 500, json: createError(500, "Mocked failure") });
  });
  await page.goto("/playlists/p1?sort=title");

  await expect(main(page)).toContainText("More tracks could not be loaded.");
  await expect(sortBy(page, "Title")).toBeDisabled();
  await main(page).getByRole("button", { name: "Try again" }).press("Enter");

  await expect(sortBy(page, "Title")).toBeEnabled();
  await expect(main(page).getByRole("table")).toHaveAttribute("aria-rowcount", "102");
  // Back to the first rows.
  await main(page).getByRole("region", { name: "Tracks of Mix" }).focus();
  await page.keyboard.press("Home");
  await expect.poll(() => firstTitles(page, 2)).toEqual(["Track 1", "Track 2"]);
});
