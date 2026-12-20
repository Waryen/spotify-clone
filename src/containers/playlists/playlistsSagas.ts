import type { SagaIterator } from "redux-saga";
import { call, cancelled, put, takeLatest, takeLeading } from "redux-saga/effects";

import {
  getPlaylists,
  getPlaylistTracks,
  SessionExpiredError,
  SpotifyError
} from "@/services/spotify";
import { getErrorMessage, notifyError } from "@/store/toolkit";
import type { Playlist, Track } from "@/types/models";

import { loadPlaylists, playlistsFailed, playlistsLoaded } from "./slice";
import {
  closePlaylistTracks,
  loadPlaylistTracks,
  playlistTracksFailed,
  playlistTracksLoaded
} from "./tracksSlice";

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

function* loadPlaylistTracksSaga(
  action: ReturnType<typeof loadPlaylistTracks | typeof closePlaylistTracks>
): SagaIterator<void> {
  // Closing a playlist only cancels its load.
  if (!loadPlaylistTracks.match(action)) return;
  const controller = new AbortController();
  try {
    const tracks: Track[] = yield call(getPlaylistTracks, action.payload, controller.signal);
    yield put(playlistTracksLoaded(tracks));
  } catch (error) {
    // The client has already started a new login.
    if (error instanceof SessionExpiredError) return;
    const message = getErrorMessage(error);
    // Expected for some followed playlists: the page explains it, so it is not a failure to report.
    const isDenied = error instanceof SpotifyError && error.status === 403;
    yield put(playlistTracksFailed({ message, isDenied }));
    if (!isDenied) yield notifyError("Could not load the tracks", message);
  } finally {
    // The playlist was closed: the pages left are of no use.
    if (yield cancelled()) controller.abort();
  }
}

export default function* playlistsSaga(): SagaIterator<void> {
  // One request at a time: React's strict mode runs effects twice.
  yield takeLeading(loadPlaylists.type, loadPlaylistsSaga);
  // Only the open playlist matters.
  yield takeLatest([loadPlaylistTracks.type, closePlaylistTracks.type], loadPlaylistTracksSaga);
}
