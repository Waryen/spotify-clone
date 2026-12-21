import { nanoid } from "@reduxjs/toolkit";
import type { RouterHistory } from "@tanstack/react-router";
import type { SagaIterator } from "redux-saga";
import { call, put, select, take, takeEvery, takeLatest, takeLeading } from "redux-saga/effects";

import {
  addTracks,
  createPlaylist as requestPlaylist,
  getPlaylists,
  getPlaylistTracks,
  SessionExpiredError,
  SpotifyError
} from "@/services/spotify";
import {
  getErrorMessage,
  hasMorePages,
  loadPage,
  notifyError,
  optimisticUpdate
} from "@/store/toolkit";
import type { Playlist, Track } from "@/types/models";
import { RequestStatus } from "@/types/requests";

import { selectPlaylist, selectPlaylistsList, selectTracksList } from "./selectors";
import {
  addTrackToPlaylist,
  createPlaylist,
  creationConfirmed,
  creationFailed,
  creationStarted,
  loadPlaylists,
  playlistsFailed,
  playlistsLoaded
} from "./slice";
import {
  closePlaylistTracks,
  loadMorePlaylistTracks,
  loadPlaylistTracks,
  loadWholePlaylistTracks,
  playlistTracksFailed,
  playlistTracksLoaded,
  type PlaylistTracksState,
  trackAdditionConfirmed,
  trackAdditionFailed,
  trackAdditionStarted
} from "./tracksSlice";

function* playlistsErrorSaga(error: unknown): SagaIterator<void> {
  // The client has already started a new login.
  if (error instanceof SessionExpiredError) return;
  const message = getErrorMessage(error);
  yield put(playlistsFailed(message));
  yield notifyError("Could not load your playlists", message);
}

function* loadPlaylistsSaga(): SagaIterator<void> {
  yield call(loadPage<Playlist>, {
    selectList: selectPlaylistsList,
    fetchPage: getPlaylists,
    loaded: playlistsLoaded,
    onError: playlistsErrorSaga
  });
}

function* createPlaylistSaga({ payload }: ReturnType<typeof createPlaylist>): SagaIterator<void> {
  const key: string = yield call(nanoid);
  yield call(optimisticUpdate<Playlist>, {
    apply: creationStarted({ key, name: payload.name }),
    request: () => requestPlaylist(payload),
    commit: (playlist) => creationConfirmed({ key, playlist }),
    rollback: creationFailed(key),
    successMessage: "Playlist created",
    errorMessage: "Could not create the playlist"
  });
}

function* openNewPlaylistSaga(
  history: RouterHistory,
  { payload }: ReturnType<typeof creationConfirmed>
): SagaIterator<void> {
  yield call(history.push, `/playlists/${encodeURIComponent(payload.playlist.id)}`);
}

function* tracksErrorSaga(error: unknown): SagaIterator<void> {
  // The client has already started a new login.
  if (error instanceof SessionExpiredError) return;
  const message = getErrorMessage(error);
  // Only the first page is asked for without a cursor.
  const { nextCursor }: PlaylistTracksState = yield select(selectTracksList);
  // Expected for some followed playlists: the page explains it, so it is not a failure to report.
  const isDenied =
    nextCursor === undefined && error instanceof SpotifyError && error.status === 403;
  yield put(playlistTracksFailed({ message, isDenied }));
  if (!isDenied) yield notifyError("Could not load the tracks", message);
}

function* loadTracksPageSaga(playlistId: string): SagaIterator<void> {
  yield call(loadPage<Track>, {
    selectList: selectTracksList,
    fetchPage: (cursor, signal) => getPlaylistTracks(playlistId, cursor, signal),
    loaded: playlistTracksLoaded,
    onError: tracksErrorSaga
  });
}

/** Loads every page of a playlist in turn, and waits to be asked again after a failure. */
function* loadWholePlaylistSaga(playlistId: string): SagaIterator<void> {
  for (;;) {
    yield call(loadTracksPageSaga, playlistId);
    const list: PlaylistTracksState = yield select(selectTracksList);
    if (list.status === RequestStatus.ERROR) {
      yield take(loadMorePlaylistTracks.type);
    } else if (list.status === RequestStatus.SUCCESS && hasMorePages(list)) {
      yield put(loadMorePlaylistTracks());
    } else {
      // Complete, or the session has expired and the user logs in again.
      return;
    }
  }
}

/** Loads the pages of a playlist for as long as it is open. */
function* openPlaylistSaga(
  action: ReturnType<
    typeof loadPlaylistTracks | typeof loadWholePlaylistTracks | typeof closePlaylistTracks
  >
): SagaIterator<void> {
  // Closing a playlist only cancels its load.
  if (loadWholePlaylistTracks.match(action)) {
    yield call(loadWholePlaylistSaga, action.payload);
  } else if (loadPlaylistTracks.match(action)) {
    yield call(loadTracksPageSaga, action.payload);
    yield takeLeading(loadMorePlaylistTracks.type, loadTracksPageSaga, action.payload);
  }
}

function* addTrackSaga({ payload }: ReturnType<typeof addTrackToPlaylist>): SagaIterator<void> {
  const playlist: Playlist | undefined = yield select(selectPlaylist, payload.playlistId);
  const name = playlist?.name ?? "the playlist";
  yield call(optimisticUpdate<void>, {
    apply: trackAdditionStarted(payload),
    request: () => addTracks(payload.playlistId, [payload.track.uri]),
    commit: () => trackAdditionConfirmed(payload),
    rollback: trackAdditionFailed(payload),
    successMessage: `Added to ${name}`,
    errorMessage: `Could not add “${payload.track.name}” to ${name}`
  });
}

export default function* playlistsSaga(history: RouterHistory): SagaIterator<void> {
  // One request at a time: React's strict mode runs effects twice.
  yield takeLeading(loadPlaylists.type, loadPlaylistsSaga);
  yield takeEvery(createPlaylist.type, createPlaylistSaga);
  yield takeEvery(creationConfirmed.type, openNewPlaylistSaga, history);
  yield takeEvery(addTrackToPlaylist.type, addTrackSaga);
  // Only the open playlist matters.
  yield takeLatest(
    [loadPlaylistTracks.type, loadWholePlaylistTracks.type, closePlaylistTracks.type],
    openPlaylistSaga
  );
}
