import { nanoid } from "@reduxjs/toolkit";
import type { RouterHistory } from "@tanstack/react-router";
import type { SagaIterator } from "redux-saga";
import { call, put, select, take, takeEvery, takeLatest, takeLeading } from "redux-saga/effects";

import {
  addTracks,
  createPlaylist as requestPlaylist,
  getPlaylists,
  getPlaylistTracks,
  removeTracks,
  SessionExpiredError,
  SpotifyError,
  toPlaylistDescription,
  updatePlaylist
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

import {
  selectHasEarlierEdit,
  selectIsAdding,
  selectIsFetchingFrom,
  selectIsRemovingFrom,
  selectPlaylist,
  selectPlaylistsList,
  selectTracksList
} from "./selectors";
import {
  addTrackToPlaylist,
  createPlaylist,
  creationConfirmed,
  creationFailed,
  creationStarted,
  editConfirmed,
  editFailed,
  editPlaylistDetails,
  editStarted,
  loadPlaylists,
  type PendingDetailsEdit,
  playlistsFailed,
  playlistsLoaded,
  removeTrackFromPlaylist
} from "./slice";
import {
  closePlaylistTracks,
  loadMorePlaylistTracks,
  loadPlaylistTracks,
  loadWholePlaylistTracks,
  playlistTracksFailed,
  playlistTracksFetching,
  playlistTracksLoaded,
  type PlaylistTracksState,
  trackAdditionConfirmed,
  trackAdditionFailed,
  trackAdditionStarted,
  type TrackRemoval,
  trackRemovalConfirmed,
  trackRemovalFailed,
  trackRemovalStarted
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

/**
 * Waits until Spotify has answered the earlier edits of the playlist, so that it keeps the last
 * one, as the app shows.
 */
function* settleEarlierEditsSaga({ playlistId, key }: PendingDetailsEdit): SagaIterator<void> {
  while (yield select(selectHasEarlierEdit, playlistId, key)) {
    yield take([editConfirmed.type, editFailed.type]);
  }
}

function* editDetailsSaga({ payload }: ReturnType<typeof editPlaylistDetails>): SagaIterator<void> {
  const key: string = yield call(nanoid);
  const edit: PendingDetailsEdit = {
    ...payload,
    description: toPlaylistDescription(payload.description),
    key
  };
  // What the user saw before this edit.
  const playlist: Playlist | undefined = yield select(selectPlaylist, edit.playlistId);
  const oldName = playlist?.name ?? "the playlist";
  yield call(optimisticUpdate<void>, {
    apply: editStarted(edit),
    request: function* () {
      yield call(settleEarlierEditsSaga, edit);
      yield call(updatePlaylist, edit.playlistId, edit);
    },
    commit: () => editConfirmed(edit),
    rollback: editFailed(key),
    successMessage: `${edit.name} saved`,
    errorMessage: `Could not save the details of ${oldName}`
  });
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

/**
 * Waits until Spotify has answered every removal from the playlist: until then, where its pages
 * start is not known.
 */
function* settleRemovalsSaga(playlistId: string): SagaIterator<void> {
  while (yield select(selectIsRemovingFrom, playlistId)) {
    yield take([trackRemovalConfirmed.type, trackRemovalFailed.type]);
  }
}

/**
 * Waits until the page of the playlist on its way has arrived: Spotify may serve it before or after
 * a removal, which moves its offsets.
 */
function* settlePageSaga(playlistId: string): SagaIterator<void> {
  while (yield select(selectIsFetchingFrom, playlistId)) {
    yield take([
      playlistTracksLoaded.type,
      playlistTracksFailed.type,
      closePlaylistTracks.type,
      loadPlaylistTracks.type,
      loadWholePlaylistTracks.type
    ]);
  }
}

/** Waits until Spotify has answered an addition of the track to the playlist. */
function* settleAdditionSaga(playlistId: string, uri: string): SagaIterator<void> {
  while (yield select(selectIsAdding, playlistId, uri)) {
    yield take([trackAdditionConfirmed.type, trackAdditionFailed.type]);
  }
}

/** A page is asked for only once no removal can move its offsets. */
function* beforeTracksFetchSaga(playlistId: string): SagaIterator<void> {
  yield call(settleRemovalsSaga, playlistId);
  yield put(playlistTracksFetching());
}

function* loadTracksPageSaga(playlistId: string): SagaIterator<void> {
  yield call(loadPage<Track>, {
    beforeFetch: () => beforeTracksFetchSaga(playlistId),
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

/** How many times the loaded tracks of the playlist hold the track. */
function* countLoadedSaga(playlistId: string, uri: string): SagaIterator<number> {
  const list: PlaylistTracksState = yield select(selectTracksList);
  return list.playlistId === playlistId ? list.items.filter((item) => item.uri === uri).length : 0;
}

function* removeTrackSaga({
  payload: { playlistId, track }
}: ReturnType<typeof removeTrackFromPlaylist>): SagaIterator<void> {
  // Its button is gone once it is removed, but the action may be dispatched twice.
  const list: PlaylistTracksState = yield select(selectTracksList);
  const isPending = list.pendingRemovals.some(
    (removal) => removal.playlistId === playlistId && removal.track.uri === track.uri
  );
  if (isPending) return;
  const occurrences: number = yield call(countLoadedSaga, playlistId, track.uri);
  const removal: TrackRemoval = { playlistId, track, occurrences };
  const playlist: Playlist | undefined = yield select(selectPlaylist, playlistId);
  const name = playlist?.name ?? "the playlist";
  yield call(optimisticUpdate<number>, {
    apply: trackRemovalStarted(removal),
    // Returns how many copies are loaded when Spotify is asked.
    request: function* () {
      // Spotify could remove the track before it adds it.
      yield call(settleAdditionSaga, playlistId, track.uri);
      yield call(settlePageSaga, playlistId);
      const loaded: number = yield call(countLoadedSaga, playlistId, track.uri);
      yield call(removeTracks, playlistId, [track.uri]);
      return loaded;
    },
    commit: (loaded) =>
      trackRemovalConfirmed({ ...removal, lateOccurrences: loaded - occurrences }),
    rollback: trackRemovalFailed(removal),
    successMessage: `Removed from ${name}`,
    errorMessage: `Could not remove “${track.name}” from ${name}`
  });
}

export default function* playlistsSaga(history: RouterHistory): SagaIterator<void> {
  // One request at a time: React's strict mode runs effects twice.
  yield takeLeading(loadPlaylists.type, loadPlaylistsSaga);
  yield takeEvery(createPlaylist.type, createPlaylistSaga);
  yield takeEvery(creationConfirmed.type, openNewPlaylistSaga, history);
  yield takeEvery(editPlaylistDetails.type, editDetailsSaga);
  yield takeEvery(addTrackToPlaylist.type, addTrackSaga);
  yield takeEvery(removeTrackFromPlaylist.type, removeTrackSaga);
  // Only the open playlist matters.
  yield takeLatest(
    [loadPlaylistTracks.type, loadWholePlaylistTracks.type, closePlaylistTracks.type],
    openPlaylistSaga
  );
}
