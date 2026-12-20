import { Locator, Page } from "@playwright/test";

import { createPage, createPlaylistResponse } from "../src/testing/fixtures";
import { expect, failRequest, servePages, test } from "./fixtures";

const PLAYLISTS_URL = /^https:\/\/api\.spotify\.com\/v1\/me\/playlists\?/;

const library = (page: Page) => page.getByRole("complementary", { name: "Your Library" });
const playlist = (page: Page, name: string) =>
  library(page).getByRole("link", { name: new RegExp(`^${name}`) });

type Style = { name: string; row: string };

/** The colours that mark the current playlist. */
const styleOf = (link: Locator): Promise<Style> =>
  link.evaluate((element) => ({
    name: getComputedStyle(element.querySelector("p")!).color,
    row: getComputedStyle(element).backgroundColor
  }));

/** The contrast ratio of WCAG between two opaque colours. */
const contrast = ({ name, row }: Style) => {
  const luminance = (color: string) => {
    const [r, g, b] = color.match(/\d+/g)!.map((channel) => {
      const value = Number(channel) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [dark, light] = [luminance(name), luminance(row)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
};

const playlists = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    createPlaylistResponse({
      id: `p${i}`,
      name: `Playlist ${count - i}`,
      items: { total: i },
      ...(i === 1 && { images: null })
    })
  );

test("the library loads page by page as it is scrolled, in Spotify's order", async ({ page }) => {
  const all = playlists(101);
  const names = all.map(({ name }) => new RegExp(`^${name}Playlist · \\d+ track`));
  const second = Promise.withResolvers<void>();
  const offsets = await servePages(page, PLAYLISTS_URL, all, (offset) =>
    offset === 50 ? second.promise : undefined
  );

  await page.goto("/");

  const links = library(page).getByRole("link");
  await expect(links).toHaveText(names.slice(0, 50));
  await expect(links.nth(0).locator("img")).toBeVisible();
  await expect(links.nth(1).locator("img")).toHaveCount(0);
  await expect(links.nth(1).locator("svg")).toBeVisible();
  // Long enough for the next page to be asked for, if it were.
  await page.waitForTimeout(300);
  expect([...offsets]).toEqual([0]);

  await links.last().scrollIntoViewIfNeeded();
  await expect(library(page).getByRole("status")).toHaveText("Loading more playlists");
  await expect(library(page).locator(".animate-pulse").first()).toBeVisible();
  second.resolve();
  await expect(links).toHaveText(names.slice(0, 100));

  await links.last().scrollIntoViewIfNeeded();
  await expect(links).toHaveText(names);
  await expect(library(page).getByRole("status")).toHaveCount(0);
  expect([...offsets]).toEqual([0, 50, 100]);
});

test("the whole library can be reached with the keyboard, even after a failure", async ({
  page
}) => {
  const all = playlists(51);
  await servePages(page, PLAYLISTS_URL, all);
  await page.goto("/");
  const links = library(page).getByRole("link");
  await expect(links).toHaveCount(50);
  await failRequest(page, "GET", PLAYLISTS_URL);

  await links.first().focus();
  for (let i = 1; i < 50; i++) await page.keyboard.press("Tab");
  await expect(links.nth(49)).toBeFocused();
  await expect(library(page)).toContainText("More playlists could not be loaded.");
  await expect(links).toHaveCount(50);

  await servePages(page, PLAYLISTS_URL, all);
  await page.keyboard.press("Tab");
  await expect(library(page).getByRole("button", { name: "Try again" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(links).toHaveCount(51);
  await page.keyboard.press("Tab");
  await expect(links.last()).toBeFocused();
});

test("a playlist beyond the first page of the library can be opened by its URL", async ({
  page
}) => {
  const offsets = await servePages(page, PLAYLISTS_URL, playlists(201));

  await page.goto("/playlists/p120");

  await expect(page.getByRole("heading", { level: 1, name: "Playlist 81" })).toBeVisible();
  await expect(playlist(page, "Playlist 81")).toHaveAttribute("aria-current", "page");
  expect([...offsets]).toEqual([0, 50, 100]);
});

test("a playlist is not found once the whole library has loaded without it", async ({ page }) => {
  const last = Promise.withResolvers<void>();
  const offsets = await servePages(page, PLAYLISTS_URL, playlists(101), (offset) =>
    offset === 100 ? last.promise : undefined
  );

  await page.goto("/playlists/unknown");

  await expect.poll(() => [...offsets]).toEqual([0, 50, 100]);
  await expect(page.getByRole("main")).toContainText("Loading the playlist");
  last.resolve();
  await expect(page.getByRole("heading", { name: "Playlist not found" })).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`a playlist is selected with a click or Enter in the ${colorScheme} theme`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await expect(page.getByRole("main")).toContainText("Select a playlist");
    const mix = playlist(page, "Mix");
    const focus = playlist(page, "Focus");

    await mix.click();
    await expect(page).toHaveURL("/playlists/p1");
    await expect(mix).toHaveAttribute("aria-current", "page");
    await expect(focus).not.toHaveAttribute("aria-current");

    await page.keyboard.press("Tab");
    await expect(focus).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/playlists/p2");
    await expect(focus).toHaveAttribute("aria-current", "page");
    await expect(mix).not.toHaveAttribute("aria-current");

    // Hovering a playlist highlights it too: wait until that has faded out.
    await page.mouse.move(0, 0);
    await expect(mix).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const other = await styleOf(mix);
    await expect.poll(async () => (await styleOf(focus)).row).not.toBe(other.row);
    expect((await styleOf(focus)).name).not.toBe(other.name);
    await expect.poll(async () => contrast(await styleOf(focus))).toBeGreaterThanOrEqual(4.5);
  });
}

test("the playlist of the URL is the current one", async ({ page }) => {
  await page.goto("/playlists/p2?sort=title");

  await expect(playlist(page, "Focus")).toHaveAttribute("aria-current", "page");
  await expect(playlist(page, "Mix")).not.toHaveAttribute("aria-current");
});

test("skeletons are shown until the playlists are loaded, and a message if there are none", async ({
  page
}) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(PLAYLISTS_URL, async (route) => {
    await promise;
    await route.fulfill({ json: createPage([]) });
  });

  await page.goto("/");
  const status = library(page).getByRole("status");
  await expect(status).toContainText("Loading your playlists");
  await expect(status.locator("[aria-hidden=true]").first()).toBeVisible();

  resolve();
  await expect(library(page)).toContainText("You have no playlists yet.");
  await expect(status).toHaveCount(0);
});

test("playlists that fail to load can be loaded again", async ({ page }) => {
  await failRequest(page, "GET", PLAYLISTS_URL);
  await page.goto("/");
  await expect(library(page)).toContainText("Your playlists could not be loaded.");
  await expect(page.getByRole("region", { name: /notifications/i })).toContainText(
    "Could not load your playlists"
  );

  await page.unroute(PLAYLISTS_URL);
  await library(page).getByRole("button", { name: "Try again" }).click();

  await expect(playlist(page, "Mix")).toBeVisible();
});
