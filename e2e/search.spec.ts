import { Page, Route } from "@playwright/test";

import { createPage, createTrack } from "../src/testing/fixtures";
import { expect, failRequest, servePages, test } from "./fixtures";

const SEARCH_URL = /^https:\/\/api\.spotify\.com\/v1\/search\?/;

const main = (page: Page) => page.getByRole("main");
const titles = (page: Page) => main(page).getByRole("rowheader");
/** Only the rows near the view are in the page, but screen readers are told how many there are. */
const expectResultCount = (page: Page, count: number) =>
  expect(main(page).getByRole("table")).toHaveAttribute("aria-rowcount", String(count + 1));
const tracks = (count: number) =>
  Array.from({ length: count }, (_, i) => createTrack({ id: `t${i}`, name: `Track ${i + 1}` }));
const fulfillResults = (route: Route, ...names: string[]) =>
  route.fulfill({ json: { tracks: createPage(names.map((name) => createTrack({ name }))) } });
const serveResults = (
  page: Page,
  count: number,
  hold?: (offset: number) => Promise<void> | undefined
) => servePages(page, SEARCH_URL, tracks(count), hold, (results) => ({ tracks: results }));
const search = async (page: Page, query: string) => {
  await page.getByRole("searchbox", { name: "Search for tracks" }).fill(query);
  await page.keyboard.press("Enter");
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`a search shows its results in the ${colorScheme} theme, also after a reload`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await search(page, "ada");

    const expectResults = async () => {
      await expect(
        main(page).getByRole("heading", { level: 1, name: "Results for “ada”" })
      ).toBeVisible();
      const rows = main(page).getByRole("table", { name: "Results for “ada”" }).getByRole("row");
      await expect(rows).toHaveText([
        "#TitleArtistAlbumDuration",
        "1First trackAda, GraceAlbum3:00",
        "2Second trackGraceAlbum3:00",
        "3Third trackAda, GraceAnother album3:00"
      ]);
      await expect(rows.nth(1).locator("img")).toBeVisible();
    };
    await expectResults();
    await expect(page).toHaveURL("/?q=ada");

    await page.reload();
    await expectResults();
  });
}

test("the results load page by page with the keyboard, until there are none left", async ({
  page
}) => {
  const third = Promise.withResolvers<void>();
  const offsets = await serveResults(page, 25, (offset) =>
    offset === 20 ? third.promise : undefined
  );
  await page.goto("/?q=ada");
  await expect(titles(page).first()).toHaveText("Track 1");

  await main(page).getByRole("region", { name: "Results for “ada”" }).focus();
  await expect(async () => {
    await page.keyboard.press("End");
    expect([...offsets]).toEqual([0, 10, 20]);
  }).toPass();
  await expect(main(page).getByRole("status")).toHaveText("Loading more results");
  await expect(main(page).locator(".animate-pulse").first()).toBeVisible();
  await expectResultCount(page, 20);
  third.resolve();

  await expectResultCount(page, 25);
  await page.keyboard.press("End");
  await expect(titles(page).last()).toHaveText("Track 25");
  // The rows in the page are the last ones, in order.
  const names = tracks(25).map(({ name }) => name);
  await expect(async () => {
    const shown = await titles(page).allTextContents();
    expect(shown).toEqual(names.slice(-shown.length));
  }).toPass();
  await expect(main(page).getByRole("status")).toHaveCount(0);
  expect([...offsets]).toEqual([0, 10, 20]);
});

test("only the results of the last search are shown", async ({ page }) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(SEARCH_URL, async (route) => {
    if (route.request().url().includes("q=new")) return fulfillResults(route, "New");
    await promise;
    // The app may have given up on this request.
    await fulfillResults(route, "Old").catch(() => {});
  });
  await page.goto("/");

  await search(page, "old");
  await expect(main(page).getByRole("status")).toContainText("Loading the results");
  await search(page, "new");
  await expect(titles(page)).toHaveText(["New"]);
  resolve();

  // Long enough for the late results to be shown, if they were.
  await page.waitForTimeout(300);
  await expect(titles(page)).toHaveText(["New"]);
});

test("a search keeps the playlist selected, and an empty one shows its tracks", async ({
  page
}) => {
  await page.route(SEARCH_URL, (route) => fulfillResults(route, "Found"));
  await page.goto("/playlists/p1");
  await expect(titles(page)).toHaveCount(3);
  const playlist = page.getByRole("link", { name: /^Mix/ });

  await search(page, "ada");
  await expect(titles(page)).toHaveText(["Found"]);
  await expect(playlist).toHaveAttribute("aria-current", "page");

  await search(page, "");
  await expect(main(page).getByRole("heading", { level: 1, name: "Mix" })).toBeVisible();
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
  await expect(playlist).toHaveAttribute("aria-current", "page");
});

test("a search without results says so, even with a very long query", async ({ page }) => {
  await page.route(SEARCH_URL, (route) => fulfillResults(route));
  const query = "x".repeat(300);

  await page.goto(`/?q=${query}`);

  await expect(main(page)).toContainText(`No tracks match “${query}”.`);
  const overflow = await main(page).evaluate(
    (element) => element.scrollWidth - element.clientWidth
  );
  expect(overflow).toBe(0);
});

test("results that fail to load can be loaded again with the keyboard", async ({ page }) => {
  await failRequest(page, "GET", SEARCH_URL);
  await page.goto("/?q=ada");
  await expect(main(page)).toContainText("The results could not be loaded.");
  await expect(page.getByRole("region", { name: /notifications/i })).toContainText(
    "Could not load the results"
  );

  await page.unroute(SEARCH_URL);
  await main(page).getByRole("button", { name: "Try again" }).press("Enter");

  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
});

test("next results that fail to load keep the current ones, and can be loaded again", async ({
  page
}) => {
  await serveResults(page, 15);
  await page.route(SEARCH_URL, (route) =>
    route.request().url().includes("offset=0")
      ? route.fallback()
      : route.fulfill({ status: 500, json: {} })
  );
  await page.goto("/?q=ada");
  await expect(titles(page)).toHaveCount(10);
  await titles(page).last().scrollIntoViewIfNeeded();
  await expect(main(page)).toContainText("More results could not be loaded.");
  await expect(titles(page)).toHaveCount(10);

  const offsets = await serveResults(page, 15);
  await main(page).getByRole("button", { name: "Try again" }).press("Enter");

  await expect(titles(page)).toHaveCount(15);
  expect([...offsets]).toEqual([10]);
});
