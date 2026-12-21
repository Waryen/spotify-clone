import { createBrowserHistory, RouterProvider } from "@tanstack/react-router";
import React from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";

import { AuthProvider } from "./containers/auth";
import { createAppRouter } from "./router";
import { ThemedToaster } from "./routes/-ThemedToaster";
import { setupStore } from "./store/store";

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);

// Shared by the router and the sagas, which log the user in.
const history = createBrowserHistory();
const store = setupStore(undefined, history);
const router = createAppRouter(history);

root.render(
  <React.StrictMode>
    <Provider store={store}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
      <ThemedToaster />
    </Provider>
  </React.StrictMode>
);
