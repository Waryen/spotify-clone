import { act, renderHook } from "@testing-library/react";

import { useTheme } from ".";

const root = document.documentElement;

/** The hook of a page that has just loaded, which reads the saved choice again. */
const freshUseTheme = async () => {
  vi.resetModules();
  const { useTheme } = await import(".");
  return () => useTheme();
};

/** The `<meta name="theme-color">` of index.html, one per system theme. */
const addThemeColors = () => {
  for (const [scheme, color] of [
    ["light", "#ffffff"],
    ["dark", "#121212"]
  ]) {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.dataset.scheme = scheme;
    meta.media = `(prefers-color-scheme: ${scheme})`;
    meta.content = color;
    document.head.append(meta);
  }
};

const themeColorMedia = () =>
  Object.fromEntries(
    [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((meta) => [
      meta.dataset.scheme,
      meta.media
    ])
  );

beforeEach(() => {
  addThemeColors();
});

afterEach(() => {
  vi.restoreAllMocks();
  const { result } = renderHook(() => useTheme());
  act(() => result.current[1]("system"));
  localStorage.clear();
  document.head.innerHTML = "";
});

describe("useTheme", () => {
  it("follows the system by default", () => {
    const { result } = renderHook(() => useTheme());

    expect(result.current[0]).toBe("system");
    expect(root).not.toHaveAttribute("data-theme");
  });

  it.each(["light", "dark"] as const)(
    "forces the %s theme, keeps the choice and colours the browser with it",
    (theme) => {
      const { result } = renderHook(() => useTheme());

      act(() => result.current[1](theme));

      expect(result.current[0]).toBe(theme);
      expect(root).toHaveAttribute("data-theme", theme);
      expect(localStorage.getItem("theme")).toBe(theme);
      const other = theme === "light" ? "dark" : "light";
      expect(themeColorMedia()).toEqual({ [theme]: "all", [other]: "not all" });
    }
  );

  it("follows the system again, and forgets the choice", () => {
    const { result } = renderHook(() => useTheme());
    act(() => result.current[1]("dark"));

    act(() => result.current[1]("system"));

    expect(result.current[0]).toBe("system");
    expect(root).not.toHaveAttribute("data-theme");
    expect(localStorage.getItem("theme")).toBeNull();
    expect(themeColorMedia()).toEqual({
      light: "(prefers-color-scheme: light)",
      dark: "(prefers-color-scheme: dark)"
    });
  });

  it("shares the choice with every component that uses it", () => {
    const first = renderHook(() => useTheme());
    const second = renderHook(() => useTheme());

    act(() => first.result.current[1]("light"));

    expect(second.result.current[0]).toBe("light");
  });

  it("starts with the saved choice", async () => {
    localStorage.setItem("theme", "dark");

    const { result } = renderHook(await freshUseTheme());

    expect(result.current[0]).toBe("dark");
  });

  it("ignores a saved value that is not a theme", async () => {
    localStorage.setItem("theme", "sepia");

    const { result } = renderHook(await freshUseTheme());

    expect(result.current[0]).toBe("system");
  });

  it("follows a choice made in another tab", () => {
    const { result } = renderHook(() => useTheme());

    act(() => {
      localStorage.setItem("theme", "dark");
      window.dispatchEvent(new StorageEvent("storage", { key: "theme", newValue: "dark" }));
    });

    expect(result.current[0]).toBe("dark");
    expect(root).toHaveAttribute("data-theme", "dark");
  });

  it("still switches when the choice cannot be saved", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    const { result } = renderHook(() => useTheme());

    act(() => result.current[1]("dark"));

    expect(result.current[0]).toBe("dark");
    expect(root).toHaveAttribute("data-theme", "dark");
  });
});
