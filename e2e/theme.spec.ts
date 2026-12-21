import { Page } from "@playwright/test";

import { createError } from "../src/testing/fixtures";
import { expect, test } from "./fixtures";

const BACKGROUNDS = { light: "rgb(255, 255, 255)", dark: "rgb(18, 18, 18)" } as const;
const BACKGROUND_COLORS = { light: "#ffffff", dark: "#121212" } as const;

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

const SURFACES = { light: "rgb(255, 255, 255)", dark: "rgb(31, 31, 31)" } as const;
const THEME_LABELS = { light: "Light", dark: "Dark", system: "System" } as const;

const themeSwitch = (page: Page) => page.getByRole("button", { name: /^Theme: / });

/** Chooses a theme with the keyboard, from the theme switch. */
const chooseTheme = async (page: Page, theme: keyof typeof THEME_LABELS) => {
  await themeSwitch(page).focus();
  await page.keyboard.press("Enter");
  const option = page.getByRole("menuitemradio", { name: THEME_LABELS[theme] });
  await option.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(themeSwitch(page)).toBeFocused();
};

/** The colours the browser paints its own interface with, in the current system theme. */
const themeColor = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find(
        (meta) => !meta.media || matchMedia(meta.media).matches
      )?.content
  );

for (const [system, chosen] of [
  ["light", "dark"],
  ["dark", "light"]
] as const) {
  test.describe(`with a ${system} system theme`, () => {
    test.use({ colorScheme: system });

    test(`the ${chosen} theme switches the whole app, toasts and dialogs included`, async ({
      page
    }) => {
      // Creating a playlist fails, to show a toast.
      await page.route(/^https:\/\/api\.spotify\.com\/v1\/me\/playlists(\?|$)/, (route) =>
        route.request().method() === "POST"
          ? route.fulfill({ status: 500, json: createError(500, "Mocked failure") })
          : route.fallback()
      );
      await page.goto("/");
      await expect(themeSwitch(page)).toHaveAccessibleName("Theme: System");
      expect(await themeColor(page)).toBe(BACKGROUND_COLORS[system]);

      await chooseTheme(page, chosen);

      await expect(themeSwitch(page)).toHaveAccessibleName(`Theme: ${THEME_LABELS[chosen]}`);
      await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS[chosen]);
      expect(await themeColor(page)).toBe(BACKGROUND_COLORS[chosen]);

      const library = page.getByRole("complementary", { name: "Your Library" });
      await library.getByRole("button", { name: "Create" }).click();
      const dialog = page.getByRole("dialog", { name: "Create playlist" });
      await expect(dialog).toHaveCSS("background-color", SURFACES[chosen]);
      await dialog.getByRole("textbox", { name: /^Name/ }).fill("Rock");
      await dialog.getByRole("textbox", { name: /^Name/ }).press("Enter");

      const toast = page.locator("[data-sonner-toast]");
      await expect(toast).toContainText("Could not create the playlist");
      await expect(toast).toHaveCSS("background-color", SURFACES[chosen]);
      await expect(page.locator("[data-sonner-toaster]")).toHaveAttribute(
        "data-sonner-theme",
        chosen
      );
    });

    test(`the ${chosen} theme is used from the first paint after a reload`, async ({ page }) => {
      await page.goto("/");
      await chooseTheme(page, chosen);

      // Without the entry point, only the HTML, its inline script and its stylesheets are applied.
      await page.route("**/src/index.tsx*", (route) => route.abort());
      await page.reload();

      await expect(page.locator("#root")).toBeEmpty();
      await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS[chosen]);
      expect(await themeColor(page)).toBe(BACKGROUND_COLORS[chosen]);
    });

    test(`the ${chosen} theme stays when the system theme changes`, async ({ page }) => {
      await page.goto("/");
      await chooseTheme(page, chosen);

      await page.emulateMedia({ colorScheme: chosen });
      await page.emulateMedia({ colorScheme: system });

      await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS[chosen]);
    });
  });
}

test("going back to System follows the system theme again, after a reload too", async ({
  page
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await chooseTheme(page, "dark");
  await page.reload();
  await expect(themeSwitch(page)).toHaveAccessibleName("Theme: Dark");

  await chooseTheme(page, "system");
  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS.light);
  await page.reload();
  await expect(themeSwitch(page)).toHaveAccessibleName("Theme: System");
  await page.emulateMedia({ colorScheme: "dark" });

  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS.dark);
  expect(await themeColor(page)).toBe(BACKGROUND_COLORS.dark);
});

test("a saved value that is not a theme is ignored", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "purple"));
  await page.emulateMedia({ colorScheme: "dark" });

  await page.goto("/");

  await expect(themeSwitch(page)).toHaveAccessibleName("Theme: System");
  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS.dark);
});

test("a theme chosen in another tab is followed", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(themeSwitch(page)).toHaveAccessibleName("Theme: System");

  // A page of the same origin that makes no call to Spotify.
  const otherTab = await context.newPage();
  await otherTab.goto("/robots.txt");
  await otherTab.evaluate(() => localStorage.setItem("theme", "dark"));

  await expect(themeSwitch(page)).toHaveAccessibleName("Theme: Dark");
  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS.dark);

  await otherTab.evaluate(() => localStorage.removeItem("theme"));

  await expect(themeSwitch(page)).toHaveAccessibleName("Theme: System");
  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS.light);
});

test("a theme is still applied when the browser cannot save it", async ({ page }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "theme") throw new DOMException("The storage is blocked", "SecurityError");
      return setItem.call(this, key, value);
    };
  });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");

  await chooseTheme(page, "dark");

  await expect(themeSwitch(page)).toHaveAccessibleName("Theme: Dark");
  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS.dark);

  await page.reload();

  await expect(themeSwitch(page)).toHaveAccessibleName("Theme: System");
  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUNDS.light);
});
