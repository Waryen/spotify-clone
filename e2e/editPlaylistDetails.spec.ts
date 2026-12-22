import { type App, expect, test } from "./fixtures";

const EDIT = "PUT /playlists/p1";

/** Fills the dialog of the "Edit details" button of the open playlist, and submits it. */
const edit = async ({ button, dialog }: App, name: string, description?: string) => {
  await button("Edit details").click();
  await dialog.getByLabel("Name").fill(name);
  if (description !== undefined) await dialog.getByLabel("Description").fill(description);
  await dialog.getByLabel("Name").press("Enter");
};

test.beforeEach(async ({ page }) => {
  await page.goto("/playlists/p1");
});

test("a playlist's details are edited with the keyboard @themes", async ({
  page,
  spotify,
  app
}) => {
  const confirm = await spotify.intercept(EDIT, { held: true });

  await app.button("Edit details").press("Enter");
  await expect(app.dialog).toHaveAccessibleName("Edit details");
  await expect(app.dialog.getByLabel("Name")).toBeFocused();
  await expect(app.dialog.getByLabel("Name")).toHaveValue("Mix");
  await expect(app.dialog.getByLabel("Description")).toHaveValue("Description of Mix");
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Rock");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Loud");
  await page.keyboard.press("Enter");
  await page.keyboard.type("songs");
  await app.dialog.getByLabel("Name").press("Enter");

  await expect(app.dialog).toHaveCount(0);
  await expect(app.button("Edit details")).toBeFocused();
  await expect(app.heading).toHaveText("Rock");
  await expect(app.main).toContainText("Loud songs");
  await expect(app.links).toHaveText([/^Rock/, /^Focus/]);
  confirm();

  await expect(app.toasts).toContainText("Rock saved");
  await expect(app.heading).toHaveText("Rock");
  expect(spotify.bodies(EDIT)).toEqual([{ name: "Rock", description: "Loud songs" }]);
});

test("details need a name, and a description if they had one, as Spotify cannot remove it", async ({
  spotify,
  app
}) => {
  const name = app.dialog.getByLabel("Name");
  const description = app.dialog.getByLabel("Description");

  await edit(app, "  ", "");
  await expect(name).toHaveAccessibleDescription("Enter a name for the playlist.");
  await expect(name).toBeFocused();

  await name.fill("Rock");
  await name.press("Enter");
  await expect(description).toHaveAccessibleDescription(
    "Spotify cannot remove a description. Write a new one instead."
  );
  await expect(description).toBeFocused();
  await expect(app.heading).toHaveText("Mix");
  expect(spotify.bodies(EDIT)).toEqual([]);

  await description.fill("Loud songs");
  await app.dialog.getByRole("button", { name: "Save" }).click();
  await expect(app.dialog).toHaveCount(0);
  await expect(app.heading).toHaveText("Rock");
  await expect(app.main).toContainText("Loud songs");
  expect(spotify.bodies(EDIT)).toEqual([{ name: "Rock", description: "Loud songs" }]);
});

test("details Spotify rejects go back to the old ones, with an error the keyboard can reach", async ({
  page,
  spotify,
  app
}) => {
  await spotify.intercept(EDIT, { status: 400 });
  await edit(app, "Rock", "Loud songs");

  await expect(app.toasts).toContainText("Could not save the details of Mix");
  await expect(app.heading).toHaveText("Mix");
  await expect(app.main).toContainText("Description of Mix");
  await expect(app.links).toHaveText([/^Mix/, /^Focus/]);
  await page.keyboard.press("Alt+KeyT");
  await expect(app.toasts.locator(":focus")).toHaveCount(1);

  // A click outside closes the dialog, but not one on the toast.
  await app.button("Edit details").click();
  await app.toasts.getByText("Could not save the details of Mix").click();
  await expect(app.dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(app.dialog).toHaveCount(0);
});

test("cancelled changes are forgotten, and unchanged details are not sent", async ({
  page,
  spotify,
  app
}) => {
  await app.button("Edit details").click();
  await app.dialog.getByLabel("Name").fill("Rock");
  await page.keyboard.press("Escape");
  await expect(app.dialog).toHaveCount(0);
  await expect(app.heading).toHaveText("Mix");

  await app.button("Edit details").click();
  await expect(app.dialog.getByLabel("Name")).toHaveValue("Mix");
  await app.dialog.getByRole("button", { name: "Save" }).click();
  await expect(app.dialog).toHaveCount(0);
  await expect(app.button("Edit details")).toBeFocused();
  await expect(app.heading).toHaveText("Mix");

  // Requests arrive in order: a stray one would come before this edit.
  await edit(app, "Rock");
  await expect(app.toasts).toContainText("Rock saved");
  expect(spotify.bodies(EDIT)).toEqual([{ name: "Rock", description: "Description of Mix" }]);
});

test("edits are sent one after the other, and a later one is kept when an earlier fails", async ({
  spotify,
  app
}) => {
  const rejectFirst = await spotify.intercept(EDIT, { status: 500, held: true });

  for (const name of ["Rock", "Jazz"]) {
    await edit(app, name);
    await expect(app.heading).toHaveText(name);
  }
  expect(spotify.bodies(EDIT)).toHaveLength(1);
  rejectFirst();

  await expect(app.toasts).toContainText("Jazz saved");
  await expect(app.heading).toHaveText("Jazz");
  await expect(app.links).toHaveText([/^Jazz/, /^Focus/]);
  expect(spotify.bodies(EDIT)).toEqual([
    { name: "Rock", description: "Description of Mix" },
    { name: "Jazz", description: "Description of Mix" }
  ]);
});
