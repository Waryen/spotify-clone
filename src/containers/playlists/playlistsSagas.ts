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
function* waitWhile(condition: (state: PlaylistsState) => boolean | undefined): SagaIterator<void> {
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

/** A change that can only be sent once Spotify has answered the earlier one. */
const dependsOn = (change: PendingChange, earlier: PendingChange) => {
  if (change.playlistId !== earlier.playlistId) return false;
  switch (change.type) {
    case "create":
      return false;
    case "edit":
      // Spotify must keep the last one.
      return earlier.type === "edit";
    case "remove":
      // Spotify could remove the track before it adds it.
      if (earlier.type === "add") return earlier.track.uri === change.track.uri;
  }
  // Its positions, and the version it leaves the playlist in, count on the changes before it.
  return earlier.type === "move";
};

const mustWait = ({ pending, open }: PlaylistsState, change: PendingChange) => {
  const index = pending.findIndex(({ key }) => key === change.key);
  // Spotify may serve the page on its way before or after a removal, which moves its offsets.
  const isPageMoving =
    change.type === "remove" && open.playlistId === change.playlistId && open.isFetching;
  return (
    isPageMoving ||
    pending.slice(0, Math.max(index, 0)).some((earlier) => dependsOn(change, earlier))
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
