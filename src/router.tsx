import { createRouter, type RouterHistory } from "@tanstack/react-router";

import { ErrorPage } from "./routes/-ErrorPage";
import { NotFoundPage } from "./routes/-NotFoundPage";
import { routeTree } from "./routeTree.gen";

export const createAppRouter = (history: RouterHistory) =>
  createRouter({
    routeTree,
    history,
    defaultErrorComponent: ErrorPage,
    defaultNotFoundComponent: NotFoundPage,
    // The main area of the app shell scrolls, not the window.
    scrollRestoration: true,
    scrollToTopSelectors: ["main"],
    // Every search param is text. By default the router reads `?q=1999` as a number.
    parseSearch: (search) => Object.fromEntries(new URLSearchParams(search)),
    stringifySearch: (search) => {
      const entries = Object.entries(search).filter(([, value]) => value !== undefined);
      const params = new URLSearchParams(entries).toString();
      return params && `?${params}`;
    }
  });

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
