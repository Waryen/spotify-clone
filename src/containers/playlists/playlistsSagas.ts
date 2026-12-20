import type { SagaIterator } from "redux-saga";
import { call, put, takeLeading } from "redux-saga/effects";

import { getPlaylists, SessionExpiredError } from "@/services/spotify";
import { getErrorMessage, notifyError } from "@/store/toolkit";
import type { Playlist } from "@/types/models";

import { loadPlaylists, playlistsFailed, playlistsLoaded } from "./slice";

function* loadPlaylistsSaga(): SagaIterator<void> {
  try {
    const playlists: Playlist[] = yield call(getPlaylists);
    yield put(playlistsLoaded(playlists));
  } catch (error) {
    // The client has already started a new login.
    if (error instanceof SessionExpiredError) return;
    const message = getErrorMessage(error);
    yield put(playlistsFailed(message));
    yield notifyError("Could not load your playlists", message);
  }
}

export default function* playlistsSaga(): SagaIterator<void> {
  // One request at a time: React's strict mode runs effects twice.
  yield takeLeading(loadPlaylists.type, loadPlaylistsSaga);
}
