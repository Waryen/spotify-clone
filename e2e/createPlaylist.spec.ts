import { Page } from "@playwright/test";

import { createError, createPage, createPlaylistResponse } from "../src/testing/fixtures";
import { expect, test } from "./fixtures";

const PLAYLISTS_URL = /^https:\/\/api\.spotify\.com\/v1\/me\/playlists(\?|$)/;
const NEW_ITEMS_URL = /^https:\/\/api\.spotify\.com\/v1\/playlists\/new\/items\?/;

const library = (page: Page) => page.getByRole("complementary", { name: "Your Library" });
const items = (page: Page) => library(page).getByRole("listitem");
const opener = (page: Page) => library(page).getByRole("button", { name: "Create" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Create playlist" });
const nameField = (page: Page) => dialog(page).getByRole("textbox", { name: /^Name/ });
const toasts = (page: Page) => page.getByRole("region", { name: /notifications/i });

/** Answers the creations once `confirmation` is resolved, and returns what they have sent. */
const mockCreation = async (
  page: Page,
  { status = 201, confirmation }: { status?: number; confirmation?: Promise<void> } = {}
) => {
  const bodies: { name: string; description?: string }[] = [];
  await page.route(PLAYLISTS_URL, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON();
    bodies.push(body);
    await confirmation;
    await route.fulfill({
      status,
      json:
        status === 201
          ? createPlaylistResponse({ id: "new", description: null, ...body })
          : createError(status, "Mocked failure")
    });
  });
  await page.route(NEW_ITEMS_URL, (route) => route.fulfill({ json: createPage([]) }));
  return bodies;
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`a playlist is created with the keyboard in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const confirmation = Promise.withResolvers<void>();
    const bodies = await mockCreation(page, { confirmation: confirmation.promise });
    await page.goto("/");
    await expect(items(page)).toHaveCount(2);

    await opener(page).press("Enter");
    await expect(nameField(page)).toBeFocused();
    await page.keyboard.type("Rock");
    await page.keyboard.press("Tab");
    await page.keyboard.type("Loud songs");
    await nameField(page).press("Enter");

    await expect(dialog(page)).toHaveCount(0);
    await expect(items(page)).toHaveText([/^Rock/, /^Mix/, /^Focus/]);
    // It has no page yet.
    await expect(items(page).first().getByRole("link")).toHaveCount(0);
    await expect(page).toHaveURL("/");
    confirmation.resolve();

    await expect(page).toHaveURL("/playlists/new");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Rock" })).toBeVisible();
    await expect(main).toContainText("Loud songs");
    await expect(main).toContainText("There are no tracks in this playlist yet.");
    await expect(toasts(page)).toContainText("Playlist created");
    await expect(items(page)).toHaveText([/^Rock/, /^Mix/, /^Focus/]);
    await expect(items(page).first().getByRole("link")).toHaveAttribute("aria-current", "page");
    expect(bodies).toEqual([{ name: "Rock", description: "Loud songs" }]);
  });
}

test("a playlist needs a name, but no description", async ({ page }) => {
  const bodies = await mockCreation(page);
  await page.goto("/");
  await opener(page).click();
  const submit = dialog(page).getByRole("button", { name: "Create" });

  await nameField(page).fill("   ");
  await submit.click();
  await expect(nameField(page)).toHaveAccessibleDescription("Enter a name for the playlist.");
  await expect(nameField(page)).toBeFocused();
  await expect(dialog(page).getByText("Enter a name for the playlist.")).toBeVisible();
  expect(bodies).toEqual([]);

  await nameField(page).fill("Rock");
  await submit.click();
  await expect(page).toHaveURL("/playlists/new");
  expect(bodies).toEqual([{ name: "Rock" }]);
});

test("a playlist Spotify rejects leaves the library, with an error", async ({ page }) => {
  const confirmation = Promise.withResolvers<void>();
  await mockCreation(page, { status: 500, confirmation: confirmation.promise });
  await page.goto("/");
  await opener(page).click();
  await nameField(page).fill("Rock");
  await nameField(page).press("Enter");
  await expect(items(page)).toHaveText([/^Rock/, /^Mix/, /^Focus/]);

  confirmation.resolve();

  await expect(toasts(page)).toContainText("Could not create the playlist");
  await expect(items(page)).toHaveText([/^Mix/, /^Focus/]);
  await expect(page).toHaveURL("/");
});

test("closing the dialog creates nothing and gives the focus back", async ({ page }) => {
  const bodies = await mockCreation(page);
  await page.goto("/");
  const ways = [
    () => page.keyboard.press("Escape"),
    () => dialog(page).getByRole("button", { name: "Cancel" }).click(),
    () => dialog(page).getByRole("button", { name: "Close" }).click()
  ];

  for (const close of ways) {
    await opener(page).click();
    await nameField(page).fill("Rock");
    await close();
    await expect(dialog(page)).toHaveCount(0);
    await expect(opener(page)).toBeFocused();
  }

  await expect(items(page)).toHaveCount(2);
  expect(bodies).toEqual([]);
});

test("several playlists are created at the same time, even with the same name", async ({
  page
}) => {
  const confirmations = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  let created = 0;
  await page.route(PLAYLISTS_URL, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const id = `new-${++created}`;
    await confirmations[created - 1].promise;
    await route.fulfill({
      status: 201,
      json: createPlaylistResponse({ id, description: null, ...route.request().postDataJSON() })
    });
  });
  await page.route(/^https:\/\/api\.spotify\.com\/v1\/playlists\/new-\d\/items\?/, (route) =>
    route.fulfill({ json: createPage([]) })
  );
  await page.goto("/");

  for (const count of [3, 4]) {
    await opener(page).click();
    await nameField(page).fill("Rock");
    await nameField(page).press("Enter");
    await expect(dialog(page)).toHaveCount(0);
    await expect(items(page)).toHaveCount(count);
  }
  await expect(items(page)).toHaveText([/^Rock/, /^Rock/, /^Mix/, /^Focus/]);

  confirmations[1].resolve();
  await expect(page).toHaveURL("/playlists/new-2");
  confirmations[0].resolve();
  await expect(page).toHaveURL("/playlists/new-1");

  await expect(items(page)).toHaveText([/^Rock/, /^Rock/, /^Mix/, /^Focus/]);
  await expect(items(page).getByRole("link", { name: /^Rock/ })).toHaveCount(2);
});
