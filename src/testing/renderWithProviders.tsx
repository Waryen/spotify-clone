import { createMemoryHistory, RouterContextProvider, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { Provider } from "react-redux";

import { createAppRouter } from "@/router";
import { type RootState, setupStore } from "@/store/store";

interface Options {
  url?: string;
  preloadedState?: Partial<RootState>;
}

/**
 * Renders a component with the store and the router of the app, or the page of `url` when no
 * component is given. A component rendered alone can link and navigate, but matches no route.
 */
export function renderWithProviders(ui?: ReactNode, { url = "/", preloadedState }: Options = {}) {
  const history = createMemoryHistory({ initialEntries: [url] });
  const store = setupStore(preloadedState, history);
  const router = createAppRouter(history);

  const view = render(
    <Provider store={store}>
      {ui === undefined ? (
        <RouterProvider router={router} />
      ) : (
        <RouterContextProvider router={router}>{ui}</RouterContextProvider>
      )}
    </Provider>
  );

  return { ...view, store, router, history };
}
