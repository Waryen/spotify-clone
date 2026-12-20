import { configureStore } from "@reduxjs/toolkit";
import { createBrowserHistory, type RouterHistory } from "@tanstack/react-router";
import createSagaMiddleware from "redux-saga";

import { connectAuth } from "@/containers/auth";

import reducers from "./reducers";
import rootSaga from "./sagas";

export type RootState = ReturnType<typeof reducers>;

/** In the app, `history` must be the one of the router. */
export function setupStore(
  preloadedState?: Partial<RootState>,
  history: RouterHistory = createBrowserHistory()
) {
  const sagaMiddleware = createSagaMiddleware();

  const store = configureStore({
    reducer: reducers,
    preloadedState,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat([sagaMiddleware])
  });

  connectAuth(store, sagaMiddleware);
  sagaMiddleware.run(rootSaga, history);

  return store;
}

export type AppStore = ReturnType<typeof setupStore>;
export type AppDispatch = AppStore["dispatch"];
