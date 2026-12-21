import { type Page } from "@playwright/test";

import type { PlaylistItemResponse } from "../src/services/spotify/responses";
import {
  createError,
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  createUser,
  TRACKS
} from "../src/testing/fixtures";
import { expect, test } from "./fixtures";

const ITEMS_URL = /^https:\/\/api\.spotify\.com\/v1\/playlists\/p1\/items/;
const PLAYLIST_URL = /^https:\/\/api\.spotify\.com\/v1\/playlists\/p1\?/;
const PLAYLISTS_URL = /^https:\/\/api\.spotify\.com\/v1\/me\/playlists\?/;

const main = (page: Page) => page.getByRole("main");
const titles = (page: Page) => main(page).getByRole("rowheader");
const row = (page: Page, name: string) => main(page).getByRole("row", { name: new RegExp(name) });
const menuButton = (page: Page, name: string) =>
  main(page).getByRole("button", { name: `More options for ${name}` });
const toasts = (page: Page) => page.getByRole("region", { name: /notifications/i });
/** Read by screen readers as it changes. After the table: the one before it is about the sort. */
const announcement = (page: Page) => main(page).locator("[aria-live=polite]").last();

interface Move {
  range_start: number;
  insert_before: number;
  snapshot_id: string;
}

/**
 * Mix, mine, holds `items` and moves them as Spotify would. A move gets a new snapshot, unless
 * `answer` holds it: it then fails once the promise it returns settles. The library was loaded
 * before Mix last changed: only Mix itself has its snapshot, "s1".
 */
const mockMix = async (
  page: Page,
  items: PlaylistItemResponse[] = TRACKS.map(createPlaylistItem),
  answer: (move: Move, index: number) => Promise<void> | undefined = () => undefined,
  playlist = createPlaylistResponse({ id: "p1", name: "Mix" })
) => {
  const moves: Move[] = [];
  await page.route(PLAYLISTS_URL, (route) =>
    route.fulfill({ json: createPage([{ ...playlist, snapshot_id: "s0" }]) })
  );
  await page.route(PLAYLIST_URL, (route) =>
    route.fulfill({ json: { ...playlist, snapshot_id: `s${moves.length + 1}` } })
  );
  await page.route(ITEMS_URL, async (route) => {
    const request = route.request();
    if (request.method() !== "PUT") {
      return route.fulfill({ json: createPage(items) });
    }
    const move = request.postDataJSON() as Move;
    const index = moves.push(move) - 1;
    const failure = answer(move, index);
    if (failure) {
      await failure;
      return route.fulfill({ status: 500, json: createError(500, "Oops") });
    }
    const [moved] = items.splice(move.range_start, 1);
    const before =
      move.insert_before > move.range_start ? move.insert_before - 1 : move.insert_before;
    items.splice(before, 0, moved);
    return route.fulfill({ json: { snapshot_id: `s${moves.length + 1}` } });
  });
  return moves;
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`a track is dragged to a new position, which Spotify saves, in the ${colorScheme} theme`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    const moves = await mockMix(page);
    await page.goto("/playlists/p1");
    await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);

    // Dropped on the lower half of the last row: after it.
    const target = row(page, "Third track");
    const box = (await target.boundingBox())!;
    await row(page, "First track").dragTo(target, {
      targetPosition: { x: box.width / 2, y: box.height - 4 }
    });

    await expect(titles(page)).toHaveText(["Second track", "Third track", "First track"]);
    await expect
      .poll(() => moves)
      .toEqual([{ range_start: 0, insert_before: 3, snapshot_id: "s1" }]);

    // Dropped on the upper half of the first row: before it. The new snapshot is used.
    const first = row(page, "Second track");
    await row(page, "First track").dragTo(first, { targetPosition: { x: 10, y: 4 } });
    await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
    await expect
      .poll(() => moves.at(-1))
      .toEqual({ range_start: 2, insert_before: 0, snapshot_id: "s2" });

    // Spotify has the new order.
    await page.reload();
    await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
  });
}

test("a move that Spotify rejects goes back, with the moves made after it", async ({ page }) => {
  const failure = Promise.withResolvers<void>();
  const moves = await mockMix(page, undefined, (_, index) =>
    index === 0 ? failure.promise : undefined
  );
  await page.goto("/playlists/p1");
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);

  await main(page).getByRole("button", { name: "Remove First track" }).focus();
  await page.keyboard.press("Alt+ArrowDown");
  await expect(titles(page)).toHaveText(["Second track", "First track", "Third track"]);
  await page.keyboard.press("Alt+ArrowDown");
  await expect(titles(page)).toHaveText(["Second track", "Third track", "First track"]);
  failure.resolve();

  await expect(toasts(page)).toContainText("Could not move “First track” in Mix");
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
  // The second move was never sent: it depended on the first one.
  expect(moves).toHaveLength(1);
});

test("a track is moved with the keyboard and the row's menu, and screen readers are told where", async ({
  page
}) => {
  const moves = await mockMix(page);
  await page.goto("/playlists/p1");
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);

  await main(page).getByRole("button", { name: "Remove Second track" }).focus();
  await page.keyboard.press("Alt+ArrowDown");
  await expect(titles(page)).toHaveText(["First track", "Third track", "Second track"]);
  await expect(main(page).getByRole("button", { name: "Remove Second track" })).toBeFocused();
  await expect(announcement(page)).toHaveText("Second track moved to position 3 of 3");
  await expect.poll(() => moves).toEqual([{ range_start: 1, insert_before: 3, snapshot_id: "s1" }]);

  await menuButton(page, "Second track").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Move down" })).toBeDisabled();
  await page.getByRole("menuitem", { name: "Move up" }).press("Enter");
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
  await expect(menuButton(page, "Second track")).toBeFocused();
  await expect(announcement(page)).toHaveText("Second track moved to position 2 of 3");
  await expect
    .poll(() => moves.at(-1))
    .toEqual({ range_start: 2, insert_before: 1, snapshot_id: "s2" });

  // On the menu's button, the keys move the track and leave the menu closed.
  await menuButton(page, "Second track").focus();
  await page.keyboard.press("Alt+ArrowDown");
  await expect(titles(page)).toHaveText(["First track", "Third track", "Second track"]);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(menuButton(page, "Second track")).toBeFocused();
  await page.keyboard.press("Alt+ArrowUp");
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
  await expect.poll(() => moves).toHaveLength(4);

  // Nothing above the first track.
  await main(page).getByRole("button", { name: "Remove First track" }).focus();
  await page.keyboard.press("Alt+ArrowUp");
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
  expect(moves).toHaveLength(4);
});

test("Spotify is given the positions of the items the app does not show", async ({ page }) => {
  const items = [
    createPlaylistItem(TRACKS[0]),
    createPlaylistItem({ type: "episode" }),
    createPlaylistItem(TRACKS[1]),
    createPlaylistItem(null),
    createPlaylistItem(TRACKS[2])
  ];
  const moves = await mockMix(page, items);
  await page.goto("/playlists/p1");
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);

  await main(page).getByRole("button", { name: "Remove Third track" }).focus();
  await page.keyboard.press("Alt+ArrowUp");
  await expect(titles(page)).toHaveText(["First track", "Third track", "Second track"]);
  await expect.poll(() => moves).toEqual([{ range_start: 4, insert_before: 2, snapshot_id: "s1" }]);

  await page.keyboard.press("Alt+ArrowUp");
  await expect(titles(page)).toHaveText(["Third track", "First track", "Second track"]);
  await expect
    .poll(() => moves.at(-1))
    .toEqual({ range_start: 2, insert_before: 0, snapshot_id: "s2" });
});

test("the tracks of a sorted list cannot be moved", async ({ page }) => {
  const moves = await mockMix(page);
  await page.goto("/playlists/p1?sort=title&order=desc");
  await expect(titles(page)).toHaveText(["Third track", "Second track", "First track"]);

  await expect(row(page, "First track")).not.toHaveAttribute("draggable", "true");
  await expect(menuButton(page, "First track")).toHaveCount(0);
  await main(page).getByRole("button", { name: "Remove Second track" }).focus();
  await page.keyboard.press("Alt+ArrowDown");
  await expect(titles(page)).toHaveText(["Third track", "Second track", "First track"]);
  expect(moves).toEqual([]);
});

test("the tracks of a playlist I cannot edit cannot be moved", async ({ page }) => {
  const moves = await mockMix(
    page,
    undefined,
    undefined,
    createPlaylistResponse({
      id: "p1",
      name: "Theirs",
      owner: createUser({ id: "someone-else", display_name: "Grace" })
    })
  );
  await page.goto("/playlists/p1");
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);

  await expect(row(page, "First track")).not.toHaveAttribute("draggable", "true");
  await expect(menuButton(page, "First track")).toHaveCount(0);
  await row(page, "First track").dragTo(row(page, "Third track"));
  await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);
  expect(moves).toEqual([]);
});
