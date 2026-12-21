import { Page } from "@playwright/test";

import { createPage, createPlaylistResponse, createUser } from "../src/testing/fixtures";
import { expect, failRequest, test } from "./fixtures";

const PLAYLISTS_URL = /^https:\/\/api\.spotify\.com\/v1\/me\/playlists\?/;
const MIX_URL = "https://api.spotify.com/v1/playlists/p1";

const main = (page: Page) => page.getByRole("main");
const heading = (page: Page) => main(page).getByRole("heading", { level: 1 });
const opener = (page: Page) => main(page).getByRole("button", { name: "Edit details" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Edit details" });
const nameField = (page: Page) => dialog(page).getByRole("textbox", { name: /^Name/ });
const descriptionField = (page: Page) =>
  dialog(page).getByRole("textbox", { name: /^Description/ });
const libraryLinks = (page: Page) =>
  page.getByRole("navigation", { name: "Playlists" }).getByRole("link");
const toasts = (page: Page) => page.getByRole("region", { name: /notifications/i });

const STRANGER = createUser({ id: "user-2", display_name: "Grace" });

/** Mix is mine, Focus is not, and Team is not but is collaborative. */
const mockLibrary = (page: Page) =>
  page.route(PLAYLISTS_URL, (route) =>
    route.fulfill({
      json: createPage([
        createPlaylistResponse({ id: "p1", name: "Mix", description: "Old songs" }),
        createPlaylistResponse({ id: "p2", name: "Focus", owner: STRANGER }),
        createPlaylistResponse({ id: "p3", name: "Team", owner: STRANGER, collaborative: true })
      ])
    })
  );

/** Answers the edits of Mix once `confirmation` is resolved, and returns what they have sent. */
const mockEdit = async (page: Page, confirmation?: Promise<void>) => {
  const bodies: unknown[] = [];
  await page.route(MIX_URL, async (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    bodies.push(route.request().postDataJSON());
    await confirmation;
    await route.fulfill({ status: 200 });
  });
  return bodies;
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`a playlist's details are edited with the keyboard in the ${colorScheme} theme`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    await mockLibrary(page);
    const confirmation = Promise.withResolvers<void>();
    const bodies = await mockEdit(page, confirmation.promise);
    await page.goto("/playlists/p1");
    await expect(heading(page)).toHaveText("Mix");

    await opener(page).focus();
    await page.keyboard.press("Enter");
    await expect(nameField(page)).toBeFocused();
    await expect(nameField(page)).toHaveValue("Mix");
    await expect(descriptionField(page)).toHaveValue("Old songs");
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Rock");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Loud");
    await page.keyboard.press("Enter");
    await page.keyboard.type("songs");
    await nameField(page).press("Enter");

    await expect(dialog(page)).toHaveCount(0);
    await expect(opener(page)).toBeFocused();
    await expect(heading(page)).toHaveText("Rock");
    await expect(main(page)).toContainText("Loud songs");
    await expect(libraryLinks(page)).toHaveText([/^Rock/, /^Focus/, /^Team/]);
    confirmation.resolve();

    await expect(toasts(page)).toContainText("Rock saved");
    await expect(heading(page)).toHaveText("Rock");
    expect(bodies).toEqual([{ name: "Rock", description: "Loud songs" }]);
  });
}

test("a playlist's details need a name", async ({ page }) => {
  await mockLibrary(page);
  const bodies = await mockEdit(page);
  await page.goto("/playlists/p1");
  await opener(page).click();

  await nameField(page).fill("  ");
  await dialog(page).getByRole("button", { name: "Save" }).click();

  await expect(nameField(page)).toHaveAccessibleDescription("Enter a name for the playlist.");
  await expect(nameField(page)).toBeFocused();
  // The modal hides the page from screen readers.
  await expect(page.getByRole("heading", { level: 1, includeHidden: true })).toHaveText("Mix");
  expect(bodies).toEqual([]);
});

test("a playlist's description cannot be removed, as Spotify would ignore it", async ({ page }) => {
  await mockLibrary(page);
  const bodies = await mockEdit(page);
  await page.goto("/playlists/p1");
  await opener(page).click();

  await nameField(page).fill("Rock");
  await descriptionField(page).fill("");
  await nameField(page).press("Enter");

  await expect(descriptionField(page)).toHaveAccessibleDescription(
    "Spotify cannot remove a description. Write a new one instead."
  );
  await expect(descriptionField(page)).toBeFocused();
  await expect(page.getByRole("heading", { level: 1, includeHidden: true })).toHaveText("Mix");

  await descriptionField(page).fill("Loud songs");
  await nameField(page).press("Enter");

  await expect(dialog(page)).toHaveCount(0);
  await expect(heading(page)).toHaveText("Rock");
  await expect(main(page)).toContainText("Loud songs");
  expect(bodies).toEqual([{ name: "Rock", description: "Loud songs" }]);
});

test("details Spotify rejects go back to the old ones, with an error", async ({ page }) => {
  await mockLibrary(page);
  await failRequest(page, "PUT", MIX_URL, 400);
  await page.goto("/playlists/p1");
  await opener(page).click();

  await nameField(page).fill("Rock");
  await descriptionField(page).fill("Loud songs");
  await nameField(page).press("Enter");

  await expect(toasts(page)).toContainText("Could not save the details of Mix");
  await expect(heading(page)).toHaveText("Mix");
  await expect(main(page)).toContainText("Old songs");
  await expect(libraryLinks(page)).toHaveText([/^Mix/, /^Focus/, /^Team/]);
});

for (const [id, name] of [
  ["p2", "Focus"],
  ["p3", "Team"]
]) {
  test(`the details of a playlist I do not own cannot be edited (${name})`, async ({ page }) => {
    await mockLibrary(page);
    await page.goto(`/playlists/${id}`);

    await expect(heading(page)).toHaveText(name);
    await expect(opener(page)).toHaveCount(0);
  });
}

test("cancelled changes are forgotten, and unchanged details are not sent", async ({ page }) => {
  await mockLibrary(page);
  const bodies = await mockEdit(page);
  await page.goto("/playlists/p1");

  await opener(page).click();
  await nameField(page).fill("Rock");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(heading(page)).toHaveText("Mix");

  await opener(page).click();
  await expect(nameField(page)).toHaveValue("Mix");
  await expect(descriptionField(page)).toHaveValue("Old songs");
  await dialog(page).getByRole("button", { name: "Save" }).click();

  await expect(dialog(page)).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
  await expect(heading(page)).toHaveText("Mix");

  // Requests arrive in order: a stray one would come before this edit.
  await opener(page).click();
  await nameField(page).fill("Rock");
  await nameField(page).press("Enter");
  await expect(toasts(page)).toContainText("Rock saved");
  expect(bodies).toEqual([{ name: "Rock", description: "Old songs" }]);
});

test("a click outside closes the dialog, but a click on a toast does not", async ({ page }) => {
  await mockLibrary(page);
  await failRequest(page, "PUT", MIX_URL);
  await page.goto("/playlists/p1");
  await opener(page).click();
  await nameField(page).fill("Rock");
  await nameField(page).press("Enter");
  const toast = toasts(page).getByText("Could not save the details of Mix");
  await expect(toast).toBeVisible();

  await opener(page).click();
  await toast.click();
  await expect(dialog(page)).toBeVisible();

  await page.mouse.click(5, 5);
  await expect(dialog(page)).toHaveCount(0);
});

test("the toasts can be reached with the keyboard", async ({ page }) => {
  await mockLibrary(page);
  await failRequest(page, "PUT", MIX_URL);
  await page.goto("/playlists/p1");
  await opener(page).click();
  await nameField(page).fill("Rock");
  await nameField(page).press("Enter");
  await expect(toasts(page)).toContainText("Could not save the details of Mix");

  await page.keyboard.press("Alt+KeyT");

  await expect(toasts(page).locator(":focus")).toHaveCount(1);
});

test("edits are sent one after the other, and a later one is kept when an earlier fails", async ({
  page
}) => {
  await mockLibrary(page);
  const bodies: unknown[] = [];
  const firstAnswer = Promise.withResolvers<void>();
  await page.route(MIX_URL, async (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    bodies.push(route.request().postDataJSON());
    if (bodies.length > 1) return route.fulfill({ status: 200 });
    await firstAnswer.promise;
    return route.fulfill({ status: 500, json: { error: { status: 500, message: "Oops" } } });
  });
  await page.goto("/playlists/p1");

  for (const name of ["Rock", "Jazz"]) {
    await opener(page).click();
    await nameField(page).fill(name);
    await nameField(page).press("Enter");
    await expect(heading(page)).toHaveText(name);
  }
  expect(bodies).toEqual([{ name: "Rock", description: "Old songs" }]);

  firstAnswer.resolve();

  await expect(toasts(page)).toContainText("Jazz saved");
  await expect(heading(page)).toHaveText("Jazz");
  await expect(libraryLinks(page)).toHaveText([/^Jazz/, /^Focus/, /^Team/]);
  expect(bodies).toEqual([
    { name: "Rock", description: "Old songs" },
    { name: "Jazz", description: "Old songs" }
  ]);
});
