import { expect, test } from "./fixtures";

const PLAYLIST_URL = "/playlists/p1?q=ada&sort=artist&order=desc";

test("the app shell has the search at the top and the library beside the main area", async ({
  page,
  app
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Spotify Clone");
  await expect(app.heading).toHaveText("Spotify Clone");

  const search = (await page.getByRole("searchbox").boundingBox())!;
  const aside = (await app.library.boundingBox())!;
  const area = (await app.main.boundingBox())!;

  expect(search.y + search.height).toBeLessThanOrEqual(area.y);
  expect(aside.x + aside.width).toBeLessThanOrEqual(area.x);
  const center = search.x + search.width / 2;
  expect(Math.abs(center - page.viewportSize()!.width / 2)).toBeLessThan(50);
});

test("a playlist URL is restored by a reload", async ({ page, app }) => {
  await page.goto(PLAYLIST_URL);
  await page.reload();

  await expect(app.heading).toHaveText("Results for “ada”");
  await expect(page.getByRole("searchbox")).toHaveValue("ada");
  await expect(page).toHaveURL(PLAYLIST_URL);
});

test("searches are steps of the browser history", async ({ page, app }) => {
  await page.goto("/playlists/p1");
  for (const query of ["ada", "1999"]) {
    await app.search(query);
    await expect(page).toHaveURL(`/playlists/p1?q=${query}`);
  }

  await page.goBack();
  await expect(page).toHaveURL("/playlists/p1?q=ada");
  await expect(page.getByRole("searchbox")).toHaveValue("ada");
});

test("invalid search params are ignored", async ({ page, app }) => {
  await page.goto("/playlists/p1?sort=mood&order=desc");

  await expect(app.titles).toHaveText(["First track", "Second track", "Third track"]);
  await expect(app.main.locator("[aria-sort]")).toHaveCount(0);
  await page.goto("/playlists/p1?sort=mood&order=up");
  await expect(page).toHaveURL("/playlists/p1");
});

test("an unknown URL shows a 404 page that leads back home with the keyboard", async ({
  page,
  app
}) => {
  await page.goto("/nowhere");
  await expect(app.heading).toHaveText("Page not found");

  await app.main.getByRole("link", { name: "Go to the home page" }).press("Enter");

  await expect(page).toHaveURL("/");
  await expect(app.heading).toHaveText("Spotify Clone");
});

test("a new page starts at the top, and going back restores the scroll position", async ({
  page,
  app
}) => {
  // So short that the main area has to scroll.
  await page.setViewportSize({ width: 1280, height: 120 });
  await page.goto("/playlists/p1");
  const scrollTop = () => app.main.evaluate((element) => element.scrollTop);
  await expect(app.heading).toHaveText("Mix");
  await app.main.evaluate((element) => element.scrollTo(0, 20));
  expect(await scrollTop()).toBe(20);

  await app.search("ada");
  await expect(page).toHaveURL("/playlists/p1?q=ada");
  await expect.poll(scrollTop).toBe(0);

  await page.goBack();
  await expect.poll(scrollTop).toBe(20);
});

test("a page that fails to load is replaced by an error, and can be loaded again", async ({
  page,
  app
}) => {
  // The code-split component of the playlist page, as the dev server or the build names it.
  const component = /\/playlists\.\$playlistId\.tsx\?.*tsr-split|\/playlists\._playlistId-/;
  await page.route(component, (route) => route.abort());
  await page.goto("/playlists/p1");
  await expect(page.getByRole("alert")).toContainText("Something went wrong");
  await expect(app.library).toBeVisible();

  await page.unroute(component);
  await page.getByRole("button", { name: "Try again" }).press("Enter");

  await expect(app.heading).toHaveText("Mix");
});

test("a call to Spotify with no mock fails the test", async ({ page }) => {
  test.fail();
  await page.goto("/");
  // The app could swallow the error: the test has to fail anyway.
  await page.evaluate(() => fetch("https://api.spotify.com/v1/unmocked").catch(() => {}));
});
