import { type Locator } from "@playwright/test";

import { createPlaylist, createTracks } from "../src/testing/fixtures";
import { expect, test } from "./fixtures";

const LIBRARY = "GET /me/playlists";

/** From "Playlist `count`" to "Playlist 1", with IDs from `p0`. */
const createPlaylists = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    createPlaylist(`p${i}`, `Playlist ${count - i}`, i === 1 ? { images: null } : {})
  );

/** The colours of a playlist in the library, which mark the current one. */
const styleOf = (link: Locator) =>
  link.evaluate((element) => ({
    name: getComputedStyle(element.querySelector("p")!).color,
    row: getComputedStyle(element).backgroundColor
  }));

/** The contrast ratio of WCAG between two opaque colours. */
const contrast = (...colors: string[]) => {
  const [dark, light] = colors
    .map((color) => {
      const [r, g, b] = color.match(/\d+/g)!.map((channel) => {
        const value = Number(channel) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    })
    .sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
};

test("the library loads page by page as it is scrolled, in Spotify's order", async ({
  page,
  spotify,
  app
}) => {
  spotify.playlists = createPlaylists(101);
  spotify.items = { p1: createTracks(1), p2: createTracks(12) };
  const names = spotify.playlists.map(({ name }) => new RegExp(`^${name}Playlist · \\d+ track`));
  const answerSecond = await spotify.intercept(`${LIBRARY}?offset=50`, { held: true });

  await page.goto("/");

  await expect(app.links).toHaveText(names.slice(0, 50));
  await expect(app.links.nth(1)).toHaveText("Playlist 100Playlist · 1 track");
  await expect(app.links.nth(2)).toHaveText("Playlist 99Playlist · 12 tracks");
  await expect(app.links.nth(0).locator("img")).toBeVisible();
  await expect(app.links.nth(1).locator("img")).toHaveCount(0);
  await expect(app.links.nth(1).locator("svg")).toBeVisible();
  // Long enough for the next page to be asked for, if it were.
  await page.waitForTimeout(300);
  expect(spotify.offsets(LIBRARY)).toEqual([0]);

  await app.links.last().scrollIntoViewIfNeeded();
  await expect(app.library.getByRole("status")).toHaveText("Loading more playlists");
  await expect(app.library.locator(".animate-pulse").first()).toBeVisible();
  answerSecond();
  await expect(app.links).toHaveText(names.slice(0, 100));

  await app.links.last().scrollIntoViewIfNeeded();
  await expect(app.links).toHaveText(names);
  await expect(app.library.getByRole("status")).toHaveCount(0);
  expect(spotify.offsets(LIBRARY)).toEqual([0, 50, 100]);
});

test("the whole library can be reached with the keyboard, even after a failure", async ({
  page,
  spotify,
  app
}) => {
  spotify.playlists = createPlaylists(51);
  const recover = await spotify.intercept(`${LIBRARY}?offset=50`, { status: 500 });
  await page.goto("/");
  await expect(app.links).toHaveCount(50);

  await app.links.first().focus();
  for (let i = 1; i < 50; i++) await page.keyboard.press("Tab");
  await expect(app.links.nth(49)).toBeFocused();
  await expect(app.library).toContainText("More playlists could not be loaded.");
  await expect(app.links).toHaveCount(50);

  recover();
  await page.keyboard.press("Tab");
  await expect(app.library.getByRole("button", { name: "Try again" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(app.links).toHaveCount(51);
  await page.keyboard.press("Tab");
  await expect(app.links.last()).toBeFocused();
});

test("a playlist beyond the first page of the library can be opened by its URL", async ({
  page,
  spotify,
  app
}) => {
  spotify.playlists = createPlaylists(201);
  spotify.items.p120 = createTracks(1);

  await page.goto("/playlists/p120?sort=title");

  await expect(app.heading).toHaveText("Playlist 81");
  await expect(app.library.locator("[aria-current=page]")).toHaveText(/^Playlist 81/);
  expect(spotify.offsets(LIBRARY)).toEqual([0, 50, 100]);
});

test("a playlist is not found once the whole library has loaded without it", async ({
  page,
  spotify,
  app
}) => {
  spotify.playlists = createPlaylists(101);
  spotify.items.unknown = [];
  const answerLast = await spotify.intercept(`${LIBRARY}?offset=100`, { held: true });

  await page.goto("/playlists/unknown");

  await expect.poll(() => spotify.offsets(LIBRARY)).toEqual([0, 50, 100]);
  await expect(app.main).toContainText("Loading the playlist");
  answerLast();
  await expect(app.heading).toHaveText("Playlist not found");
});

test("a playlist is selected with a click or Enter @themes", async ({ page, app }) => {
  await page.goto("/");
  await expect(app.main).toContainText("Select a playlist");
  const [mix, focus] = [app.links.nth(0), app.links.nth(1)];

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
  await expect(async () => {
    const current = await styleOf(focus);
    expect(current.row).not.toBe(other.row);
    expect(current.name).not.toBe(other.name);
    expect(contrast(current.name, current.row)).toBeGreaterThanOrEqual(4.5);
  }).toPass();
});

test("skeletons are shown until the playlists are loaded, and a message if there are none", async ({
  page,
  spotify,
  app
}) => {
  spotify.playlists = [];
  const answer = await spotify.intercept(LIBRARY, { held: true });

  await page.goto("/");
  const status = app.library.getByRole("status");
  await expect(status).toContainText("Loading your playlists");
  await expect(status.locator("[aria-hidden=true]").first()).toBeVisible();

  answer();
  await expect(app.library).toContainText("You have no playlists yet.");
  await expect(status).toHaveCount(0);
});

test("playlists that fail to load can be loaded again", async ({ page, spotify, app }) => {
  const recover = await spotify.intercept(LIBRARY, { status: 500 });
  await page.goto("/");
  await expect(app.library).toContainText("Your playlists could not be loaded.");
  await expect(app.toasts).toContainText("Could not load your playlists");

  recover();
  await app.library.getByRole("button", { name: "Try again" }).click();

  await expect(app.links).toHaveText([/^Mix/, /^Focus/]);
});
