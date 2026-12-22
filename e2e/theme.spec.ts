import { type Page } from "@playwright/test";

import { expect, test } from "./fixtures";

type Theme = "light" | "dark";
type Choice = "Light" | "Dark" | "System";

const BACKGROUNDS = { light: "rgb(255, 255, 255)", dark: "rgb(18, 18, 18)" };
const SURFACES = { light: "rgb(255, 255, 255)", dark: "rgb(31, 31, 31)" };

const expectColors = async (page: Page, theme: Theme) => {
  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS[theme]);
  // The browser paints its own interface with it.
  const themeColor = await page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find(
        ({ media }) => !media || matchMedia(media).matches
      )?.content
  );
  expect(themeColor).toBe({ light: "#ffffff", dark: "#121212" }[theme]);
};

/** Checks what the theme switch announces, and the colours. */
const expectTheme = async (page: Page, choice: Choice, theme: Theme) => {
  await expect(page.getByRole("button", { name: `Theme: ${choice}` })).toBeVisible();
  await expectColors(page, theme);
};

/** Chooses a theme with the keyboard, from the theme switch. */
const choose = async (page: Page, choice: Choice) => {
  await page.getByRole("button", { name: /^Theme: / }).press("Enter");
  await page.getByRole("menuitemradio", { name: choice }).press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.getByRole("button", { name: `Theme: ${choice}` })).toBeFocused();
};

/** Without the entry point, only the HTML, its inline script and its stylesheets are applied. */
const expectColorsBeforeReact = async (page: Page, theme: Theme) => {
  await page.route("**/src/index.tsx*", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("#root")).toBeEmpty();
  await expectColors(page, theme);
};

for (const [system, chosen, choice] of [
  ["light", "dark", "Dark"],
  ["dark", "light", "Light"]
] as const) {
  test.describe(`with a ${system} system theme`, () => {
    test.use({ colorScheme: system });

    test("the page has the right theme before React loads", ({ page }) =>
      expectColorsBeforeReact(page, system));

    test(`the ${chosen} theme switches the whole app, and stays`, async ({
      page,
      spotify,
      app
    }) => {
      // To show a toast.
      await spotify.intercept("POST /me/playlists", { status: 500 });
      await page.goto("/");
      await expectTheme(page, "System", system);

      await choose(page, choice);
      await expectTheme(page, choice, chosen);

      await app.library.getByRole("button", { name: "Create" }).click();
      await expect(app.dialog).toHaveCSS("background-color", SURFACES[chosen]);
      await app.dialog.getByLabel("Name").fill("Rock");
      await app.dialog.getByLabel("Name").press("Enter");
      const toast = page.locator("[data-sonner-toast]");
      await expect(toast).toContainText("Could not create the playlist");
      await expect(toast).toHaveCSS("background-color", SURFACES[chosen]);
      await expect(page.locator("[data-sonner-toaster]")).toHaveAttribute(
        "data-sonner-theme",
        chosen
      );

      await page.emulateMedia({ colorScheme: chosen });
      await page.emulateMedia({ colorScheme: system });
      await expectTheme(page, choice, chosen);
      await expectColorsBeforeReact(page, chosen);
    });
  });
}

test("going back to System follows the system theme again, after a reload too", async ({
  page,
  app
}) => {
  await page.goto("/");
  await choose(page, "Dark");
  await page.reload();
  await expectTheme(page, "Dark", "dark");

  await choose(page, "System");
  await expectTheme(page, "System", "light");
  await page.reload();
  await page.emulateMedia({ colorScheme: "dark" });
  await expectTheme(page, "System", "dark");
});

test("a saved value that is not a theme is ignored", async ({ page, app }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "purple"));
  await page.goto("/");
  await expectTheme(page, "System", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expectTheme(page, "System", "dark");
});

test("a theme chosen in another tab is followed", async ({ page, context, app }) => {
  await page.goto("/");
  await expectTheme(page, "System", "light");

  // A page of the same origin that makes no call to Spotify.
  const otherTab = await context.newPage();
  await otherTab.goto("/robots.txt");
  await otherTab.evaluate(() => localStorage.setItem("theme", "dark"));
  await expectTheme(page, "Dark", "dark");

  await otherTab.evaluate(() => localStorage.removeItem("theme"));
  await expectTheme(page, "System", "light");
});

test("a theme is still applied when the browser cannot save it", async ({ page, app }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "theme") throw new DOMException("The storage is blocked", "SecurityError");
      return setItem.call(this, key, value);
    };
  });
  await page.goto("/");

  await choose(page, "Dark");
  await expectTheme(page, "Dark", "dark");

  await page.reload();
  await expectTheme(page, "System", "light");
});
