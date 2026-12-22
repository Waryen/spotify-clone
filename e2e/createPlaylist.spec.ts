import { type App, expect, test } from "./fixtures";

const CREATE = "POST /me/playlists";

/** Fills the dialog of the "Create" button of the library, and submits it. */
const create = async ({ library, dialog }: App, name: string) => {
  await library.getByRole("button", { name: "Create" }).click();
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Name").press("Enter");
};

test("a playlist is created with the keyboard @themes", async ({ page, spotify, app }) => {
  const confirm = await spotify.intercept(CREATE, { held: true });
  const items = app.library.getByRole("listitem");
  await page.goto("/");
  await expect(items).toHaveCount(2);

  await app.library.getByRole("button", { name: "Create" }).press("Enter");
  await expect(app.dialog).toHaveAccessibleName("Create playlist");
  await expect(app.dialog.getByLabel("Name")).toBeFocused();
  await page.keyboard.type("Rock");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Loud songs");
  await app.dialog.getByLabel("Name").press("Enter");

  await expect(app.dialog).toHaveCount(0);
  await expect(items).toHaveText([/^Rock/, /^Mix/, /^Focus/]);
  // It has no page yet.
  await expect(items.first().getByRole("link")).toHaveCount(0);
  await expect(page).toHaveURL("/");
  confirm();

  await expect(page).toHaveURL("/playlists/new-1");
  await expect(app.heading).toHaveText("Rock");
  await expect(app.main).toContainText("Loud songs");
  await expect(app.main).toContainText("There are no tracks in this playlist yet.");
  await expect(app.toasts).toContainText("Playlist created");
  await expect(app.links).toHaveText([/^Rock/, /^Mix/, /^Focus/]);
  await expect(app.links.first()).toHaveAttribute("aria-current", "page");
  expect(spotify.bodies(CREATE)).toEqual([{ name: "Rock", description: "Loud songs" }]);
});

test("a playlist needs a name, but no description", async ({ page, spotify, app }) => {
  await page.goto("/");
  await create(app, "   ");

  const name = app.dialog.getByLabel("Name");
  await expect(name).toHaveAccessibleDescription("Enter a name for the playlist.");
  await expect(name).toBeFocused();
  await expect(app.dialog.getByText("Enter a name for the playlist.")).toBeVisible();
  expect(spotify.bodies(CREATE)).toEqual([]);

  await name.fill("Rock");
  await app.dialog.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL("/playlists/new-1");
  expect(spotify.bodies(CREATE)).toEqual([{ name: "Rock" }]);
});

test("a playlist Spotify rejects leaves the library, with an error", async ({
  page,
  spotify,
  app
}) => {
  const reject = await spotify.intercept(CREATE, { status: 500, held: true });
  await page.goto("/");
  await create(app, "Rock");
  await expect(app.library.getByRole("listitem")).toHaveText([/^Rock/, /^Mix/, /^Focus/]);

  reject();

  await expect(app.toasts).toContainText("Could not create the playlist");
  await expect(app.library.getByRole("listitem")).toHaveText([/^Mix/, /^Focus/]);
  await expect(page).toHaveURL("/");
});

test("closing the dialog creates nothing and gives the focus back", async ({
  page,
  spotify,
  app
}) => {
  await page.goto("/");
  const opener = app.library.getByRole("button", { name: "Create" });

  for (const close of [
    () => page.keyboard.press("Escape"),
    () => app.dialog.getByRole("button", { name: "Cancel" }).click(),
    () => app.dialog.getByRole("button", { name: "Close" }).click()
  ]) {
    await opener.click();
    await app.dialog.getByLabel("Name").fill("Rock");
    await close();
    await expect(app.dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  }

  await expect(app.links).toHaveCount(2);
  expect(spotify.bodies(CREATE)).toEqual([]);
});

test("several playlists are created at the same time, even with the same name", async ({
  page,
  spotify,
  app
}) => {
  // The last interception takes the first call.
  const confirmSecond = await spotify.intercept(CREATE, { held: true, once: true });
  const confirmFirst = await spotify.intercept(CREATE, { held: true, once: true });
  await page.goto("/");

  for (const count of [3, 4]) {
    await create(app, "Rock");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.library.getByRole("listitem")).toHaveCount(count);
  }

  confirmSecond();
  await expect(page).toHaveURL("/playlists/new-1");
  confirmFirst();
  await expect(page).toHaveURL("/playlists/new-2");
  await expect(app.links).toHaveText([/^Rock/, /^Rock/, /^Mix/, /^Focus/]);
});
