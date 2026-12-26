import type { Locator } from "@playwright/test";

import { expect, test } from "./fixtures";

/** The placement of the elements in docs/design/wireframe.png. */

const boxOf = async (locator: Locator) => {
  const { x, y, width, height } = (await locator.boundingBox())!;
  return { left: x, right: x + width, top: y, bottom: y + height };
};

test("the details of a playlist are edited from the right edge of its header @themes", async ({
  page,
  app
}) => {
  await page.goto("/playlists/p1");
  await expect(app.titles).toHaveCount(3);

  const edit = await boxOf(app.button("Edit details"));
  const table = await boxOf(app.main.getByRole("region", { name: "Tracks of Mix" }));
  const details = await boxOf(app.main.getByText("Ada · 3 tracks"));
  expect(edit.right).toBeCloseTo(table.right, 0);
  // Next to the details, not below them.
  expect(edit.top).toBeLessThan(details.bottom);
});

for (const width of [390, 768]) {
  test(`the header of a playlist leaves room for its title, ${width} pixels wide`, async ({
    page,
    app
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/playlists/p1");

    const edit = await boxOf(app.button("Edit details"));
    const header = await boxOf(app.main.locator("header"));
    const title = await boxOf(app.heading);
    expect(edit.right).toBeCloseTo(header.right, 0);
    expect(edit.top).toBeGreaterThanOrEqual(title.bottom);
    expect(header.right - title.left).toBeGreaterThan(200);
  });
}

test("the top bar ends with the picture of the user, after the theme @themes", async ({ page }) => {
  await page.goto("/");

  const avatar = page.getByRole("banner").getByRole("img", { name: "Ada" });
  await expect(avatar.locator("img")).toBeVisible();
  const theme = await boxOf(page.getByRole("button", { name: /^Theme: / }));
  expect((await boxOf(avatar)).left).toBeGreaterThanOrEqual(theme.right);
});

for (const [description, images] of [
  ["has no picture", null],
  ["has a picture that does not load", [{ url: "data:image/png,broken" }]]
] as const) {
  test(`the top bar has the initial of a user who ${description}`, async ({ page, spotify }) => {
    spotify.user = { id: "user-1", display_name: "ada", images: images && [...images] };
    await page.goto("/");

    const avatar = page.getByRole("banner").getByRole("img", { name: "ada" });
    await expect(avatar).toHaveText("A");
    await expect(avatar.locator("img")).toHaveCount(0);
  });
}

test("a track is removed with an icon button", async ({ page, app }) => {
  await page.goto("/playlists/p1");

  const remove = app.button("Remove First track");
  await expect(remove.locator("svg")).toBeVisible();
  await expect(remove).toHaveText("");
});

test("a drag handle takes the place of the row number, when the track can be moved @themes", async ({
  page,
  app
}) => {
  const row = app.main.getByRole("row", { name: "Second track" });
  const number = row.getByText("2", { exact: true });
  const handle = row.getByRole("cell").first().locator("svg");
  await page.goto("/playlists/p1");
  await expect(number).toHaveCSS("opacity", "1");
  await expect(handle).toHaveCSS("opacity", "0");

  await row.hover();
  await expect(number).toHaveCSS("opacity", "0");
  await expect(handle).toHaveCSS("opacity", "1");
  const [handleBox, rowBox] = [await boxOf(handle), await boxOf(row)];
  expect(handleBox.top + handleBox.bottom).toBeCloseTo(rowBox.top + rowBox.bottom, -1);

  // The tracks of a sorted list cannot be moved.
  await page.goto("/playlists/p1?sort=title");
  await row.hover();
  await expect(number).toHaveCSS("opacity", "1");
  await expect(handle).toHaveCount(0);
});

test("a library icon is before the title of the library", async ({ page, app }) => {
  await page.goto("/");

  const title = app.library.getByRole("heading", { name: "Your Library" });
  const icon = title.locator("svg");
  await expect(icon).toBeVisible();
  expect((await boxOf(icon)).left).toBeCloseTo((await boxOf(title)).left, 0);
});
