import { expect, type MockedSpotify, test } from "./fixtures";

const MOVE = "PUT /playlists/p1/items";

/** Waits until Spotify has been asked for `count` moves, the last one with these positions. */
const expectMove = async (spotify: MockedSpotify, count: number, from: number, before: number) => {
  await expect.poll(() => spotify.bodies(MOVE)).toHaveLength(count);
  expect(spotify.bodies(MOVE).at(-1)).toEqual({
    range_start: from,
    insert_before: before,
    // Each change gives the playlist a new version, which the next move is made in.
    snapshot_id: `s${count}`
  });
};

test("a track is dragged to a new position, which Spotify saves @themes", async ({
  page,
  spotify,
  app
}) => {
  const row = (name: string) => app.main.getByRole("row", { name });
  await page.goto("/playlists/p1");
  await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);

  // Dropped on the lower half of the last row: after it.
  const { width, height } = (await row("Third track").boundingBox())!;
  const targetPosition = { x: width / 2, y: height - 4 };
  await row("First track").dragTo(row("Third track"), { targetPosition });
  await expect(app.titles).toHaveText(["Second track", "Third track", "First track"]);
  await expectMove(spotify, 1, 0, 3);

  // Dropped on the upper half of the first row: before it.
  await row("First track").dragTo(row("Second track"), { targetPosition: { x: 10, y: 4 } });
  await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);
  await expectMove(spotify, 2, 2, 0);

  await row("First track").dragTo(row("Second track"), { targetPosition });
  await expect(app.titles).toHaveText(["Second track", "First track", "Third track"]);
  await expectMove(spotify, 3, 0, 2);
  // Spotify has the new order.
  await page.reload();
  await expect(app.titles).toHaveText(["Second track", "First track", "Third track"]);
});

test("a move that Spotify rejects goes back, with the moves made after it", async ({
  page,
  spotify,
  app
}) => {
  const reject = await spotify.intercept(MOVE, { status: 500, held: true });
  await page.goto("/playlists/p1");

  await app.button("Remove First track").press("Alt+ArrowDown");
  await expect(app.titles).toHaveText(["Second track", "First track", "Third track"]);
  await page.keyboard.press("Alt+ArrowDown");
  await expect(app.titles).toHaveText(["Second track", "Third track", "First track"]);
  reject();

  await expect(app.toasts).toContainText("Could not move “First track” in Mix");
  await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);
  // The second move was never sent: it depended on the first one.
  expect(spotify.bodies(MOVE)).toHaveLength(1);
});

test("a track is moved with the keyboard and the row's menu, and screen readers are told where", async ({
  page,
  spotify,
  app
}) => {
  // After the table: the one before it is about the sort.
  const announcement = app.main.locator("[aria-live=polite]").last();
  const menu = app.button("More options for Second track");
  await page.goto("/playlists/p1");

  await app.button("Remove Second track").press("Alt+ArrowDown");
  await expect(app.titles).toHaveText(["First track", "Third track", "Second track"]);
  await expect(app.button("Remove Second track")).toBeFocused();
  await expect(announcement).toHaveText("Second track moved to position 3 of 3");
  await expectMove(spotify, 1, 1, 3);

  await menu.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Move down" })).toBeDisabled();
  await page.getByRole("menuitem", { name: "Move up" }).press("Enter");
  await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);
  await expect(menu).toBeFocused();
  await expect(announcement).toHaveText("Second track moved to position 2 of 3");
  await expectMove(spotify, 2, 2, 1);

  // On the menu's button, the keys move the track and leave the menu closed.
  await menu.press("Alt+ArrowDown");
  await expect(app.titles).toHaveText(["First track", "Third track", "Second track"]);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(menu).toBeFocused();
  await page.keyboard.press("Alt+ArrowUp");
  await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);
  await expectMove(spotify, 4, 2, 1);

  // Nothing above the first track.
  await app.button("Remove First track").press("Alt+ArrowUp");
  await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);
  expect(spotify.bodies(MOVE)).toHaveLength(4);
});

test("Spotify is given the positions of the items the app does not show", async ({
  page,
  spotify,
  app
}) => {
  const [first, second, third] = spotify.items.p1;
  spotify.items.p1 = [first, { type: "episode" }, second, null, third];
  await page.goto("/playlists/p1");

  await app.button("Remove Third track").press("Alt+ArrowUp");
  await expect(app.titles).toHaveText(["First track", "Third track", "Second track"]);
  await expectMove(spotify, 1, 4, 2);

  await page.keyboard.press("Alt+ArrowUp");
  await expect(app.titles).toHaveText(["Third track", "First track", "Second track"]);
  await expectMove(spotify, 2, 2, 0);
});

test("the tracks of a sorted list cannot be moved", async ({ page, spotify, app }) => {
  await page.goto("/playlists/p1?sort=title&order=desc");
  await expect(app.titles).toHaveText(["Third track", "Second track", "First track"]);

  await expect(app.main.locator("[draggable=true]")).toHaveCount(0);
  await expect(app.button(/^More options/)).toHaveCount(0);
  await app.button("Remove Second track").press("Alt+ArrowDown");
  await expect(app.titles).toHaveText(["Third track", "Second track", "First track"]);
  expect(spotify.bodies(MOVE)).toEqual([]);
});
