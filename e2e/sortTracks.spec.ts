import { createTrack, createTracks } from "../src/testing/fixtures";
import { type App, expect, test } from "./fixtures";

const ITEMS = "GET /playlists/p1/items";
const WAITING_HINT = "A sort will apply once all tracks have loaded";
const WAITING_FOR_TITLE = "Sorted by title once all tracks have loaded";
const WAITING_FOR_TITLE_DESC = "Sorted by title in descending order once all tracks have loaded";

/** Checks the first tracks. The next ones may not be in the page. */
const expectFirst = ({ titles }: App, ...names: string[]) =>
  expect.poll(async () => (await titles.allTextContents()).slice(0, names.length)).toEqual(names);
const expectSorted = ({ main }: App, column: string, order: "ascending" | "descending") =>
  expect(main.getByRole("columnheader", { name: column })).toHaveAttribute("aria-sort", order);
const expectUnsorted = ({ main }: App) => expect(main.locator("[aria-sort]")).toHaveCount(0);
/** Checks what the page says of the sort, which screen readers are told as it changes. */
const expectStatus = ({ main }: App, status: string) =>
  expect(main.locator("[aria-live=polite]").first()).toHaveText(status);

test("the tracks are sorted with the keyboard, as the URL keeps @themes", async ({
  page,
  spotify,
  app
}) => {
  spotify.items.p1 = createTracks(101);
  await page.goto("/playlists/p1");
  await expectFirst(app, "Track 101", "Track 100");
  await expectStatus(app, "");

  await app.button("Title").press("Enter");
  await expectSorted(app, "Title", "ascending");
  await expect(page).toHaveURL("/playlists/p1?sort=title");
  await expectFirst(app, "Track 1", "Track 2");

  await page.keyboard.press("Space");
  await expectSorted(app, "Title", "descending");
  await expect(page).toHaveURL("/playlists/p1?sort=title&order=desc");
  await expect(app.button("Title").locator("svg")).toBeVisible();
  await expectFirst(app, "Track 101", "Track 100");

  await page.reload();
  await expectSorted(app, "Title", "descending");
  await expectFirst(app, "Track 101", "Track 100");

  await app.button("Title").press("Enter");
  await expectUnsorted(app);
  await expect(page).toHaveURL("/playlists/p1");
  await expectFirst(app, "Track 101", "Track 100", "Track 99");
});

test("the tracks are sorted by any column", async ({ page, spotify, app }) => {
  const track = (title: string, artist: string, album: string, seconds: number) =>
    createTrack(title, {
      artists: [{ name: artist }],
      album: { name: album, images: [] },
      duration_ms: seconds * 1000
    });
  spotify.items.p1 = [track("B", "2", "Y", 90), track("C", "1", "Z", 100), track("A", "3", "X", 9)];
  await page.goto("/playlists/p1");

  for (const [column, ...order] of [
    ["Artist", "C", "B", "A"],
    ["Album", "A", "B", "C"],
    ["Duration", "A", "B", "C"],
    ["Title", "A", "B", "C"]
  ]) {
    await app.button(column).click();
    await expectSorted(app, column, "ascending");
    await expect(app.titles).toHaveText(order);
    await app.button(column).click();
    await expectSorted(app, column, "descending");
    await expect(app.titles).toHaveText(order.reverse());
  }
});

test("a sort chosen while the tracks load waits for the last page @themes", async ({
  page,
  spotify,
  app
}) => {
  spotify.items.p1 = createTracks(201);
  const answerSecond = await spotify.intercept(`${ITEMS}?offset=100`, { held: true });
  const answerLast = await spotify.intercept(`${ITEMS}?offset=200`, { held: true });
  const spinner = app.main.locator(".animate-spin");
  await page.goto("/playlists/p1");
  await expect(app.status.filter({ hasText: "Loading more tracks" })).toBeVisible();
  await expectStatus(app, WAITING_HINT);
  await expectFirst(app, "Track 201", "Track 200");

  // The header stays under the pointer: the same place is clicked again.
  const box = (await app.button("Title").boundingBox())!;
  const click = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await click();
  await expect(page).toHaveURL("/playlists/p1?sort=title");
  await expectStatus(app, WAITING_FOR_TITLE);
  await expect(app.main.getByText(WAITING_FOR_TITLE)).toBeInViewport();
  await expect(app.button("Title")).toHaveAccessibleDescription(WAITING_FOR_TITLE);
  await expect(app.button("Title").locator(".animate-spin")).toBeVisible();
  await expect(app.button("Title").locator(".lucide-arrow-up")).toBeVisible();
  await expect(spinner).toHaveCount(1);
  await expectUnsorted(app);

  await click();
  await expect(page).toHaveURL("/playlists/p1?sort=title&order=desc");
  await expectStatus(app, WAITING_FOR_TITLE_DESC);
  await expect(app.button("Title").locator(".lucide-arrow-down")).toBeVisible();

  await click();
  await expect(page).toHaveURL("/playlists/p1");
  await expectStatus(app, WAITING_HINT);
  await expect(spinner).toHaveCount(0);

  // With the keyboard too.
  await app.button("Title").press("Enter");
  await expect(page).toHaveURL("/playlists/p1?sort=title");
  await page.keyboard.press("Space");
  await expect(page).toHaveURL("/playlists/p1?sort=title&order=desc");
  for (const column of ["Artist", "Album", "Duration", "Title"]) {
    await app.button(column).press("Enter");
    await expect(page).toHaveURL(`/playlists/p1?sort=${column.toLowerCase()}`);
  }

  // A page that is not the last one adds its rows, and moves none.
  answerSecond();
  await expect(app.table).toHaveAttribute("aria-rowcount", "201");
  await expectFirst(app, "Track 201", "Track 200");
  await expectStatus(app, WAITING_FOR_TITLE);
  await expectUnsorted(app);

  answerLast();
  await expectSorted(app, "Title", "ascending");
  await expectFirst(app, "Track 1", "Track 2", "Track 3");
  await expectStatus(app, "Sorted by title");
  await expect(spinner).toHaveCount(0);
  await expect(app.button("Title")).toBeFocused();
});

test("a sort in the URL waits for the last page, even after it fails to load", async ({
  page,
  spotify,
  app
}) => {
  spotify.items.p1 = createTracks(101);
  const recover = await spotify.intercept(`${ITEMS}?offset=100`, { status: 500 });
  await page.goto("/playlists/p1?sort=title&order=desc");

  await expect(app.main).toContainText("More tracks could not be loaded.");
  await expectStatus(app, WAITING_FOR_TITLE_DESC);
  await expect(app.button("Title").locator(".animate-spin")).toBeVisible();
  // Another one can be chosen after the failure.
  await app.button("Artist").click();
  await app.button("Title").click();
  await expectStatus(app, WAITING_FOR_TITLE);
  await expectUnsorted(app);
  await expectFirst(app, "Track 101", "Track 100");
  await expect(app.table).toHaveAttribute("aria-rowcount", "101");

  recover();
  await app.button("Try again").press("Enter");

  await expectSorted(app, "Title", "ascending");
  await expect(app.table).toHaveAttribute("aria-rowcount", "102");
  // Only the page that failed was asked for again.
  expect(spotify.offsets(ITEMS)).toEqual([0, 100]);
  // Back to the first rows.
  await app.main.getByRole("region", { name: "Tracks of Mix" }).focus();
  await page.keyboard.press("Home");
  await expectFirst(app, "Track 1", "Track 2");
});
