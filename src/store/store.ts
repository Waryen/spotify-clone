import { combineReducers, configureStore } from "@reduxjs/toolkit";
import type { RouterHistory } from "@tanstack/react-router";
import createSagaMiddleware from "redux-saga";
import { all } from "redux-saga/effects";

import { authReducer, authSaga, connectAuth } from "@/containers/auth";
import { playlistsReducer, playlistsSaga } from "@/containers/playlists";
import { searchReducer, searchSaga } from "@/containers/search";

const reducer = combineReducers({
  authentication: authReducer,
  playlists: playlistsReducer,
  search: searchReducer
});

export type RootState = ReturnType<typeof reducer>;

/** `history` must be the one of the router. */
export const createAppStore = (history: RouterHistory) => {
  const sagaMiddleware = createSagaMiddleware();
  const store = configureStore({
    reducer,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(sagaMiddleware)
  });

  connectAuth(store, sagaMiddleware);
  sagaMiddleware.run(function* () {
    yield all([authSaga(history), playlistsSaga(history), searchSaga()]);
  });

  return store;
};

export type AppDispatch = ReturnType<typeof createAppStore>["dispatch"];
