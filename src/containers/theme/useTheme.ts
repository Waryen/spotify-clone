import { useSyncExternalStore } from "react";

import { getTheme, setTheme, subscribe, type Theme } from "./theme";

/**
 * The theme the user has chosen, and a function to choose another one. The choice is kept in the
 * browser and shared by every component, and by every tab.
 */
export const useTheme = () => {
  const theme = useSyncExternalStore(subscribe, getTheme);
  return [theme, setTheme] as const satisfies readonly [Theme, (theme: Theme) => void];
};
