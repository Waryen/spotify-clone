import { createBrowserHistory, RouterProvider } from "@tanstack/react-router";
import React from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";

import { AuthProvider } from "./containers/auth";
import { createAppRouter } from "./router";
import { setupStore } from "./store/store";
import { Toaster } from "./ui";

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);

const store = setupStore();
const router = createAppRouter(createBrowserHistory());

root.render(
  <React.StrictMode>
    <Provider store={store}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
      <Toaster />
    </Provider>
  </React.StrictMode>
);
