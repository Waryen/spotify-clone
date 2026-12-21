/** `system` follows the theme of the operating system. */
export type Theme = "light" | "dark" | "system";

/** The same key as the inline script of index.html, which applies the theme before React loads. */
const STORAGE_KEY = "theme";

const isForced = (value: unknown): value is "light" | "dark" =>
  value === "light" || value === "dark";

const load = (): Theme => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return isForced(saved) ? saved : "system";
  } catch {
    // Storage can be blocked, e.g. by the browser's privacy settings.
    return "system";
  }
};

const save = (theme: Theme) => {
  try {
    if (theme === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The theme still applies until the page is reloaded.
  }
};

/**
 * Forces a theme with the rules of src/ui/styles.css, and colours the browser's interface with it.
 * The same as the inline script of index.html.
 */
const applyTheme = (theme: Theme) => {
  const root = document.documentElement;
  if (isForced(theme)) root.dataset.theme = theme;
  else delete root.dataset.theme;

  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const { scheme } = meta.dataset;
    if (!scheme) continue;
    meta.media = isForced(theme)
      ? scheme === theme
        ? "all"
        : "not all"
      : `(prefers-color-scheme: ${scheme})`;
  }
};

let current: Theme | undefined;
const listeners = new Set<() => void>();

export const getTheme = (): Theme => (current ??= load());

const update = (theme: Theme) => {
  current = theme;
  applyTheme(theme);
  listeners.forEach((listener) => listener());
};

export const setTheme = (theme: Theme) => {
  save(theme);
  update(theme);
};

// A choice made in another tab.
const onStorage = (event: StorageEvent) => {
  if (event.key === STORAGE_KEY || event.key === null) update(load());
};

export const subscribe = (listener: () => void) => {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
};
