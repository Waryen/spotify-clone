import { createPlaylist, STRANGER } from "../src/testing/fixtures";
import { expect, test } from "./fixtures";

for (const [description, playlist, canEditDetails, canEditTracks] of [
  ["a playlist I own", createPlaylist("p1", "Mix"), true, true],
  [
    "a collaborative playlist of someone else",
    createPlaylist("p1", "Mix", { owner: STRANGER, collaborative: true }),
    false,
    true
  ],
  ["a playlist of someone else", createPlaylist("p1", "Mix", { owner: STRANGER }), false, false]
] as const) {
  test(`${description} only has the controls I may use`, async ({ page, spotify, app }) => {
    spotify.playlists = [playlist];
    const trackCount = canEditTracks ? 3 : 0;

    await page.goto("/playlists/p1");
    await expect(app.titles).toHaveCount(3);
    await expect(app.button("Edit details")).toHaveCount(canEditDetails ? 1 : 0);
    await expect(app.button(/^Remove /)).toHaveCount(trackCount);
    await expect(app.button(/^More options for /)).toHaveCount(trackCount);
    await expect(app.main.locator("[draggable=true]")).toHaveCount(trackCount);

    spotify.items.p1 = [];
    await page.goto("/playlists/p1?q=ada");
    await expect(app.titles).toHaveCount(3);
    await expect(app.button(/^Add /)).toHaveCount(trackCount);
    await expect(app.main).toContainText(
      canEditTracks
        ? "Adding to Mix"
        : "Tracks cannot be added to Mix: only its owner can, as it is not collaborative."
    );
  });
}
