import { expect, test } from "./fixtures";

const BACKGROUNDS = { light: "rgb(255, 255, 255)", dark: "rgb(18, 18, 18)" } as const;

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`with a ${colorScheme} system theme`, () => {
    test.use({ colorScheme });

    test("the page has the right theme before React loads", async ({ page }) => {
      // Without the entry point, only the HTML and its stylesheets are applied.
      await page.route("**/src/index.tsx*", (route) => route.abort());

      await page.goto("/");

      await expect(page.locator("#root")).toBeEmpty();
      await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS[colorScheme]);
    });
  });
}

test("the page follows a change of the system theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS.light);

  await page.emulateMedia({ colorScheme: "dark" });

  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS.dark);
});
