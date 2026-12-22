import { useSyncExternalStore } from "react";

/** `system` follows the theme of the operating system. */
type Theme = "light" | "dark" | "system";

/** The same key as the inline script of index.html, which applies the theme before React loads. */
const STORAGE_KEY = "theme";
const root = document.documentElement;

/**
 * Forces a theme with the rules of src/ui/styles.css, and colours the browser's interface with it.
 * The same as the inline script of index.html. Any other value follows the system.
 */
const applyTheme = (theme: string | null) => {
  const isForced = theme === "light" || theme === "dark";
  if (isForced) root.dataset.theme = theme;
  else delete root.dataset.theme;

  for (const meta of document.querySelectorAll<HTMLMetaElement>("meta[data-scheme]")) {
    const { scheme } = meta.dataset;
    const forcedMedia = scheme === theme ? "all" : "not all";
    meta.media = isForced ? forcedMedia : `(prefers-color-scheme: ${scheme})`;
  }
};

const setTheme = (theme: Theme) => {
  try {
    if (theme === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be blocked: the theme still applies until the page is reloaded.
  }
  applyTheme(theme);
};

// A choice made in another tab.
window.addEventListener("storage", ({ key, newValue }) => {
  if (key === STORAGE_KEY || key === null) applyTheme(newValue);
});

/** The page itself holds the theme: every component that uses it follows its attribute. */
const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(root, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
};
const getTheme = () => (root.dataset.theme ?? "system") as Theme;

/**
 * The theme the user has chosen, and a function to choose another one. The choice is kept in the
 * browser and shared by every component, and by every tab.
 */
export const useTheme = () => [useSyncExternalStore(subscribe, getTheme), setTheme] as const;
