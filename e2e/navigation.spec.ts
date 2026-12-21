import { expect, test } from "./fixtures";

const PLAYLIST_URL = "/playlists/p1?q=ada&sort=artist&order=desc";

test("the app shell has the search at the top and the library beside the main area", async ({
  page
}) => {
  await page.goto("/");

  const search = await page.getByRole("searchbox", { name: "Search for tracks" }).boundingBox();
  const library = await page.getByRole("complementary", { name: "Your Library" }).boundingBox();
  const main = await page.getByRole("main").boundingBox();

  expect(search!.y + search!.height).toBeLessThanOrEqual(main!.y);
  expect(library!.x + library!.width).toBeLessThanOrEqual(main!.x);
  const center = search!.x + search!.width / 2;
  expect(Math.abs(center - page.viewportSize()!.width / 2)).toBeLessThan(50);
});

test("a playlist URL is restored by a reload", async ({ page }) => {
  await page.goto(PLAYLIST_URL);
  await page.reload();

  await expect(page.getByRole("heading", { level: 1, name: "Results for “ada”" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveValue("ada");
  await expect(page).toHaveURL(PLAYLIST_URL);
});

test("searches are steps of the browser history", async ({ page }) => {
  await page.goto("/playlists/p1");
  const search = page.getByRole("searchbox");

  await search.fill("ada");
  await search.press("Enter");
  await expect(page).toHaveURL("/playlists/p1?q=ada");
  await search.fill("1999");
  await search.press("Enter");
  await expect(page).toHaveURL("/playlists/p1?q=1999");

  await page.goBack();
  await expect(page).toHaveURL("/playlists/p1?q=ada");
  await expect(search).toHaveValue("ada");
});

test("invalid search params are ignored", async ({ page }) => {
  await page.goto("/playlists/p1?sort=mood&order=up");

  await expect(page.getByRole("heading", { level: 1, name: "Mix" })).toBeVisible();
  await expect(page).toHaveURL("/playlists/p1");
});

test("an unknown URL shows a 404 page that leads back home with the keyboard", async ({ page }) => {
  await page.goto("/nowhere");
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();

  const home = page.getByRole("main").getByRole("link", { name: "Go to the home page" });
  await home.focus();
  await home.press("Enter");

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1, name: "Spotify Clone" })).toBeVisible();
});

test("a new page starts at the top, and going back restores the scroll position", async ({
  page
}) => {
  // So short that the main area has to scroll.
  await page.setViewportSize({ width: 1280, height: 120 });
  await page.goto("/playlists/p1");
  const main = page.getByRole("main");
  const scrollTop = () => main.evaluate((element) => element.scrollTop);
  await expect(page.getByRole("heading", { level: 1, name: "Mix" })).toBeVisible();
  await main.evaluate((element) => element.scrollTo(0, 20));
  expect(await scrollTop()).toBe(20);

  await page.getByRole("searchbox").fill("ada");
  await page.getByRole("searchbox").press("Enter");
  await expect(page).toHaveURL("/playlists/p1?q=ada");
  await expect.poll(scrollTop).toBe(0);

  await page.goBack();
  await expect.poll(scrollTop).toBe(20);
});

test("a page that fails to load is replaced by an error, and can be loaded again", async ({
  page
}) => {
  let isBroken = true;
  // The code-split component of the playlist page, as the Vite dev server serves it.
  await page.route(/\/src\/routes\/playlists\.\$playlistId\.tsx\?.*tsr-split/, (route) =>
    isBroken ? route.abort() : route.fallback()
  );
  await page.goto("/playlists/p1");

  await expect(page.getByRole("alert")).toContainText("Something went wrong");
  await expect(page.getByRole("complementary", { name: "Your Library" })).toBeVisible();

  isBroken = false;
  await page.getByRole("button", { name: "Try again" }).press("Enter");

  await expect(page.getByRole("heading", { level: 1, name: "Mix" })).toBeVisible();
});
