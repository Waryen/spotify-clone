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
/** What the page says above the table about the sort, which screen readers are told as it changes. */
const sortStatus = (page: Page) => main(page).locator("[aria-live=polite]").first();
const WAITING_HINT = "A sort will apply once all tracks have loaded";
const WAITING_FOR_TITLE = "Sorted by title once all tracks have loaded";
const WAITING_FOR_TITLE_DESC = "Sorted by title in descending order once all tracks have loaded";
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
    await servePages(page, ITEMS_URL, items(101));
    await page.goto("/playlists/p1");
    await expect(main(page).getByRole("table")).toBeVisible();
    await expect(main(page).getByRole("status")).toHaveCount(0);
    await expect(sortStatus(page)).toBeEmpty();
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

for (const colorScheme of ["light", "dark"] as const) {
  test(`a sort chosen while the tracks load waits for the last page, in the ${colorScheme} theme`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    const second = Promise.withResolvers<void>();
    const last = Promise.withResolvers<void>();
    await servePages(page, ITEMS_URL, items(201), (offset) =>
      offset === 100 ? second.promise : offset === 200 ? last.promise : undefined
    );
    await page.goto("/playlists/p1");
    await expect(main(page).getByRole("table")).toBeVisible();
    await expect(main(page).getByRole("status")).toHaveText("Loading more tracks");
    for (const name of COLUMNS) await expect(sortBy(page, name)).toBeEnabled();
    await expect(sortStatus(page)).toHaveText(WAITING_HINT);
    const playlistOrder = ["Track 201", "Track 200", "Track 199"];
    await expect.poll(() => firstTitles(page, 3)).toEqual(playlistOrder);

    // The header stays under the pointer: the same place is clicked again.
    const box = (await sortBy(page, "Title").boundingBox())!;
    const click = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await click();
    await expect(page).toHaveURL(/\/playlists\/p1\?sort=title$/);
    await expect(sortStatus(page)).toHaveText(WAITING_FOR_TITLE);
    await expect(sortStatus(page)).toBeInViewport();
    await expect(sortBy(page, "Title")).toHaveAccessibleDescription(WAITING_FOR_TITLE);
    await expect(sortBy(page, "Title").locator(".animate-spin")).toBeVisible();
    await expect(sortBy(page, "Title").locator(".lucide-arrow-up")).toBeVisible();
    await expect(main(page).locator(".animate-spin")).toHaveCount(1);
    await expect(header(page, "Title")).not.toHaveAttribute("aria-sort");

    await click();
    await expect(page).toHaveURL(/\/playlists\/p1\?sort=title&order=desc$/);
    await expect(sortStatus(page)).toHaveText(WAITING_FOR_TITLE_DESC);
    await expect(sortBy(page, "Title").locator(".lucide-arrow-down")).toBeVisible();

    await click();
    await expect(page).toHaveURL(/\/playlists\/p1$/);
    await expect(sortStatus(page)).toHaveText(WAITING_HINT);
    await expect(main(page).locator(".animate-spin")).toHaveCount(0);

    // With the keyboard too.
    await sortBy(page, "Title").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/playlists\/p1\?sort=title$/);
    await page.keyboard.press("Space");
    await expect(page).toHaveURL(/\/playlists\/p1\?sort=title&order=desc$/);
    await sortBy(page, "Duration").press("Enter");
    await expect(page).toHaveURL(/\/playlists\/p1\?sort=duration$/);
    await sortBy(page, "Title").press("Enter");
    await expect(page).toHaveURL(/\/playlists\/p1\?sort=title$/);

    // A page that is not the last one adds its rows, and moves none.
    second.resolve();
    await expect(main(page).getByRole("table")).toHaveAttribute("aria-rowcount", "201");
    expect(await firstTitles(page, 3)).toEqual(playlistOrder);
    await expect(sortStatus(page)).toHaveText(WAITING_FOR_TITLE);
    await expect(header(page, "Title")).not.toHaveAttribute("aria-sort");

    last.resolve();
    await expect(header(page, "Title")).toHaveAttribute("aria-sort", "ascending");
    await expect.poll(() => firstTitles(page, 3)).toEqual(["Track 1", "Track 2", "Track 3"]);
    await expect(sortStatus(page)).toHaveText("Sorted by title");
    await expect(main(page).locator(".animate-spin")).toHaveCount(0);
    await expect(sortBy(page, "Title")).toBeFocused();
  });
}

test("a sort in the URL waits for the last page", async ({ page }) => {
  const last = Promise.withResolvers<void>();
  await servePages(page, ITEMS_URL, items(101), (offset) =>
    offset === 100 ? last.promise : undefined
  );
  await page.goto("/playlists/p1?sort=title&order=desc");

  await expect(sortStatus(page)).toHaveText(WAITING_FOR_TITLE_DESC);
  await expect(sortBy(page, "Title").locator(".animate-spin")).toBeVisible();
  await expect(header(page, "Title")).not.toHaveAttribute("aria-sort");
  last.resolve();

  await expect(header(page, "Title")).toHaveAttribute("aria-sort", "descending");
  await expect(sortStatus(page)).toHaveText("Sorted by title in descending order");
});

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

test("a page that fails to load in the background can be loaded again, and the sort then applies", async ({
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
  await page.goto("/playlists/p1");

  await expect(main(page)).toContainText("More tracks could not be loaded.");
  // Chosen after the failure, or before it: the sort waits all the same.
  await sortBy(page, "Title").click();
  await expect(sortStatus(page)).toHaveText(WAITING_FOR_TITLE);
  await expect(header(page, "Title")).not.toHaveAttribute("aria-sort");
  expect(await firstTitles(page, 2)).toEqual(["Track 101", "Track 100"]);
  await main(page).getByRole("button", { name: "Try again" }).press("Enter");

  await expect(header(page, "Title")).toHaveAttribute("aria-sort", "ascending");
  await expect(main(page).getByRole("table")).toHaveAttribute("aria-rowcount", "102");
  // Back to the first rows.
  await main(page).getByRole("region", { name: "Tracks of Mix" }).focus();
  await page.keyboard.press("Home");
  await expect.poll(() => firstTitles(page, 2)).toEqual(["Track 1", "Track 2"]);
});
