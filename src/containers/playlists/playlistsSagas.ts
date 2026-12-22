import type { RouterHistory } from "@tanstack/react-router";
import type { SagaIterator } from "redux-saga";
import { call, put, select, take, takeEvery, takeLatest, takeLeading } from "redux-saga/effects";

import {
  addTrack,
  createPlaylist,
  getPlaylists,
  getPlaylistTracks,
  moveTrack,
  removeTrack,
  updatePlaylist
} from "@/services/spotify";
import type { RootState } from "@/store/store";
import { loadPage, notifyError, notifySuccess, type PageLoad } from "@/store/toolkit";
import type { Playlist, Track } from "@/types/models";

import type { PendingChange } from "./changes";
import {
  changeConfirmed,
  changeFailed,
  changePlaylist,
  type Confirmation,
  loadPlaylists,
  openPlaylist,
  playlistsFailed,
  playlistsLoaded,
  type PlaylistsState,
  retryTracks,
  tracksFailed,
  tracksFetching,
  tracksLoaded
} from "./slice";

const libraryLoad: PageLoad<Playlist> = {
  selectList: (state) => state.playlists.library,
  fetchPage: getPlaylists,
  loaded: playlistsLoaded,
  failed: playlistsFailed,
  errorMessage: "Could not load your playlists"
};

/** Waits for as long as the condition holds. */
function* waitWhile(condition: (state: PlaylistsState) => boolean): SagaIterator<void> {
  while (yield select((state: RootState) => condition(state.playlists))) yield take("*");
}

/** Loads the pages of a playlist for as long as it is open. */
function* openPlaylistSaga({
  payload: playlistId
}: ReturnType<typeof openPlaylist>): SagaIterator<void> {
  if (!playlistId) return;
  const load: PageLoad<Track | null> = {
    selectList: (state) => state.playlists.open,
    fetchPage: (cursor, signal) => getPlaylistTracks(playlistId, cursor, signal),
    loaded: tracksLoaded,
    failed: tracksFailed,
    errorMessage: "Could not load the tracks",
    // Removals and moves change the positions of the items a page holds.
    beforeFetch: function* () {
      yield call(waitWhile, ({ pending }) =>
        pending.some(
          (change) =>
            change.playlistId === playlistId && (change.type === "remove" || change.type === "move")
        )
      );
      yield put(tracksFetching());
    }
  };
  yield call(loadPage<Track | null>, load);
  yield takeLeading(retryTracks.type, loadPage<Track | null>, load);
}

/**
 * Additions, like removals and creations, are sent together. Any other change waits for the earlier
 * ones in its playlist: it depends on them, or Spotify must keep the last one. A removal also waits
 * for the page on its way, which Spotify may serve before or after it.
 */
const mustWait = ({ pending, open }: PlaylistsState, change: PendingChange) => {
  const { type, playlistId } = change;
  const index = pending.findIndex(({ key }) => key === change.key);
  const isOrdered = type === "edit" || type === "move";
  return (
    pending.some(
      (earlier, i) =>
        i < index && earlier.playlistId === playlistId && (isOrdered || earlier.type !== type)
    ) ||
    (type === "remove" && open.playlistId === playlistId && Boolean(open.isFetching))
  );
};

const send = async (change: PendingChange, snapshotId?: string): Promise<Confirmation> => {
  switch (change.type) {
    case "create":
      return { playlist: await createPlaylist(change.details) };
    case "edit":
      await updatePlaylist(change.playlistId, change.details);
      return {};
    case "add":
      return { snapshotId: await addTrack(change.playlistId, change.track.uri) };
    case "remove":
      return { snapshotId: await removeTrack(change.playlistId, change.track.uri) };
    case "move":
      return {
        snapshotId: await moveTrack(change.playlistId, change.from, change.to, snapshotId)
      };
  }
};

/** What the user is told once Spotify has confirmed a change, if anything, or rejected it. */
const describe = (change: PendingChange, playlist = "the playlist"): [string | null, string] => {
  switch (change.type) {
    case "create":
      return ["Playlist created", "Could not create the playlist"];
    case "edit":
      return [`${change.details.name} saved`, `Could not save the details of ${playlist}`];
    case "add":
      return [`Added to ${playlist}`, `Could not add “${change.track.name}” to ${playlist}`];
    case "remove":
      return [
        `Removed from ${playlist}`,
        `Could not remove “${change.track.name}” from ${playlist}`
      ];
    case "move":
      return [null, `Could not move “${change.track.name}” in ${playlist}`];
  }
};

/** Sends a change to Spotify. Run it from `takeEvery`: cancelled, it would leave it pending. */
function* changePlaylistSaga(
  history: RouterHistory,
  { payload: change }: ReturnType<typeof changePlaylist>
): SagaIterator<void> {
  const { key, playlistId } = change;
  yield call(waitWhile, (state) => mustWait(state, change));
  const { library, open, pending }: PlaylistsState = yield select(
    (state: RootState) => state.playlists
  );
  // Taken back with an earlier move.
  if (!pending.some((other) => other.key === key)) return;

  const [success, failure] = describe(
    change,
    library.items.find(({ id }) => id === playlistId)?.name
  );
  try {
    const snapshotId = open.playlistId === playlistId ? open.snapshotId : undefined;
    const confirmation: Confirmation = yield call(send, change, snapshotId);
    yield put(changeConfirmed({ key, ...confirmation }));
    const { playlist } = confirmation;
    if (playlist) yield call(history.push, `/playlists/${encodeURIComponent(playlist.id)}`);
    if (success) yield notifySuccess(success);
  } catch (error) {
    yield put(changeFailed(key));
    yield notifyError(failure, error);
  }
}

export default function* playlistsSaga(history: RouterHistory): SagaIterator<void> {
  // One request at a time: React's strict mode runs effects twice.
  yield takeLeading(loadPlaylists.type, loadPage<Playlist>, libraryLoad);
  yield takeLatest(openPlaylist.type, openPlaylistSaga);
  yield takeEvery(changePlaylist.type, changePlaylistSaga, history);
}
