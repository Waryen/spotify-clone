import { configureStore } from "@reduxjs/toolkit";
import createSagaMiddleware from "redux-saga";

import { connectAuth } from "@/containers/auth";

import reducers from "./reducers";
import rootSaga from "./sagas";

export type RootState = ReturnType<typeof reducers>;

export function setupStore(preloadedState?: Partial<RootState>) {
  const sagaMiddleware = createSagaMiddleware();

  const store = configureStore({
    reducer: reducers,
    preloadedState,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat([sagaMiddleware])
  });

  connectAuth(store, sagaMiddleware);
  sagaMiddleware.run(rootSaga);

  return store;
}

export type AppStore = ReturnType<typeof setupStore>;
export type AppDispatch = AppStore["dispatch"];
