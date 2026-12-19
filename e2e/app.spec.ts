import { ACCESS_TOKEN, expect, test } from "./fixtures";

test("a logged-in user reaches the app", async ({ page }) => {
  const userRequest = page.waitForRequest("https://api.spotify.com/v1/me");

  await page.goto("/");

  expect((await userRequest).headers().authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
  await expect(page).toHaveTitle("Spotify Clone");
  await expect(page.getByRole("heading", { level: 1, name: "Spotify Clone" })).toBeVisible();
});
