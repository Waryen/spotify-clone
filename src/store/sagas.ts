import type { RouterHistory } from "@tanstack/react-router";
import { all } from "redux-saga/effects";

import { authSaga } from "@/containers/auth";
import { playlistsSaga } from "@/containers/playlists";
import { searchSaga } from "@/containers/search";

export default function* rootSaga(history: RouterHistory) {
  yield all([authSaga(history), playlistsSaga(history), searchSaga()]);
}
