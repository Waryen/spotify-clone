import { createBrowserHistory } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";

import { App } from "./App";
import { createAppRouter } from "./router";
import { createAppStore } from "./store/store";

// Shared by the router and the sagas, which log the user in.
const history = createBrowserHistory();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Provider store={createAppStore(history)}>
      <App router={createAppRouter(history)} />
    </Provider>
  </StrictMode>
);
