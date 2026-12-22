import { expect, test } from "./fixtures";

const REMOVE = "DELETE /playlists/p1/items";

test("tracks are removed from a playlist with the keyboard @themes", async ({ page, app }) => {
  await page.goto("/playlists/p1");
  await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);

  await app.button("Remove Second track").press("Enter");

  await expect(app.titles).toHaveText(["First track", "Third track"]);
  await expect(app.links.first()).toContainText("2 tracks");
  await expect(app.dialog).toHaveCount(0);
  await expect(app.toasts).toContainText("Removed from Mix");
  await expect(app.button("Remove Third track")).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(app.titles).toHaveText(["First track"]);
  await expect(app.button("Remove First track")).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(app.main).toContainText(
    /There are no tracks in this playlist yet.*Search for tracks/
  );
  await expect(app.links.first()).toContainText("0 tracks");

  // Spotify has them no more.
  await page.reload();
  await expect(app.main).toContainText("There are no tracks in this playlist yet.");
});

test("a removal that Spotify rejects is rolled back, and only that one", async ({
  page,
  spotify,
  app
}) => {
  const reject = await spotify.intercept(REMOVE, { status: 500, held: true, once: true });
  await page.goto("/playlists/p1");

  await app.button("Remove First track").click();
  await app.button("Remove Third track").click();
  await expect(app.titles).toHaveText(["Second track"]);
  await expect(app.links.first()).toContainText("1 track");
  await expect(app.toasts).toContainText("Removed from Mix");
  reject();

  await expect(app.toasts).toContainText("Could not remove “First track” from Mix");
  await expect(app.titles).toHaveText(["First track", "Second track"]);
  await expect(app.links.first()).toContainText("2 tracks");
});

test("every occurrence of a track is removed", async ({ page, spotify, app }) => {
  const [first, second, third] = spotify.items.p1;
  spotify.items.p1 = [first, second, first, third];
  await page.goto("/playlists/p1");
  await expect(app.links.first()).toContainText("4 tracks");

  await app.button("Remove First track").first().click();

  await expect(app.titles).toHaveText(["Second track", "Third track"]);
  await expect(app.links.first()).toContainText("2 tracks");
});
