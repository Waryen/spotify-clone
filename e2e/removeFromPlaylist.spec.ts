import { Page } from "@playwright/test";

import {
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  createUser,
  TRACKS
} from "../src/testing/fixtures";
import { expect, test } from "./fixtures";

const ITEMS_URL = /^https:\/\/api\.spotify\.com\/v1\/playlists\/p1\/items/;
const PLAYLISTS_URL = /^https:\/\/api\.spotify\.com\/v1\/me\/playlists\?/;

const main = (page: Page) => page.getByRole("main");
const titles = (page: Page) =>
  main(page).getByRole("table", { name: "Tracks of Mix" }).getByRole("rowheader");
const removeButton = (page: Page, name: string) =>
  main(page).getByRole("button", { name: `Remove ${name}` });
const libraryLink = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Playlists" })
    .getByRole("link", { name: new RegExp(`^${name}`) });
const toasts = (page: Page) => page.getByRole("region", { name: /notifications/i });

/**
 * Mix holds `tracks` and loses what is removed from it, as Spotify would, unless `reject` holds
 * a removal: it then fails once the promise `reject` returns settles.
 */
const mockMix = async (
  page: Page,
  tracks = [...TRACKS],
  reject: (uri: string) => Promise<void> | undefined = () => undefined
) => {
  await page.route(PLAYLISTS_URL, (route) =>
    route.fulfill({
      json: createPage([
        createPlaylistResponse({ id: "p1", name: "Mix", items: { total: tracks.length } })
      ])
    })
  );
  await page.route(ITEMS_URL, async (route) => {
    const request = route.request();
    if (request.method() === "DELETE") {
      const [{ uri }] = (request.postDataJSON() as { items: { uri: string }[] }).items;
      const failure = reject(uri);
      if (failure) {
        await failure;
        return route.fulfill({ status: 500, json: { error: { status: 500, message: "Oops" } } });
      }
      tracks = tracks.filter((track) => track.uri !== uri);
      return route.fulfill({ json: { snapshot_id: "s2" } });
    }
    return route.fulfill({ json: createPage(tracks.map(createPlaylistItem)) });
  });
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`tracks are removed from a playlist with the keyboard in the ${colorScheme} theme`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    await mockMix(page);
    await page.goto("/playlists/p1");
    await expect(titles(page)).toHaveText(["First track", "Second track", "Third track"]);

    await removeButton(page, "Second track").focus();
    await page.keyboard.press("Enter");

    await expect(titles(page)).toHaveText(["First track", "Third track"]);
    await expect(libraryLink(page, "Mix")).toContainText("2 tracks");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(toasts(page)).toContainText("Removed from Mix");
    await expect(removeButton(page, "Third track")).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(titles(page)).toHaveText(["First track"]);
    await expect(removeButton(page, "First track")).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(main(page)).toContainText("There are no tracks in this playlist yet.");
    await expect(libraryLink(page, "Mix")).toContainText("0 tracks");

    // Spotify has them no more.
    await page.reload();
    await expect(main(page)).toContainText("There are no tracks in this playlist yet.");
  });
}

test("a removal that Spotify rejects is rolled back, and only that one", async ({ page }) => {
  const failure = Promise.withResolvers<void>();
  await mockMix(page, [...TRACKS], (uri) => (uri === TRACKS[0].uri ? failure.promise : undefined));
  await page.goto("/playlists/p1");

  await removeButton(page, "First track").click();
  await removeButton(page, "Third track").click();
  await expect(titles(page)).toHaveText(["Second track"]);
  await expect(libraryLink(page, "Mix")).toContainText("1 track");
  await expect(toasts(page)).toContainText("Removed from Mix");
  failure.resolve();

  await expect(toasts(page)).toContainText("Could not remove “First track” from Mix");
  await expect(titles(page)).toHaveText(["First track", "Second track"]);
  await expect(libraryLink(page, "Mix")).toContainText("2 tracks");
});

test("every occurrence of a track is removed", async ({ page }) => {
  await mockMix(page, [TRACKS[0], TRACKS[1], TRACKS[0], TRACKS[2]]);
  await page.goto("/playlists/p1");
  await expect(libraryLink(page, "Mix")).toContainText("4 tracks");

  await removeButton(page, "First track").first().click();

  await expect(titles(page)).toHaveText(["Second track", "Third track"]);
  await expect(libraryLink(page, "Mix")).toContainText("2 tracks");
});

test("a playlist that is neither mine nor collaborative has no remove buttons", async ({
  page
}) => {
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
  await page.goto("/playlists/p9");

  await expect(main(page).getByRole("rowheader")).toHaveCount(TRACKS.length);
  await expect(main(page).getByRole("button", { name: /^Remove/ })).toHaveCount(0);
});
