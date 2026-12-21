import { createSelector } from "@reduxjs/toolkit";

import type { RootState } from "@/store/store";
import { hasMorePages } from "@/store/toolkit";
import type { Playlist, Track } from "@/types/models";
import { RequestStatus } from "@/types/requests";

export const selectPlaylistsList = (state: RootState) => state.playlists;

/** The playlists of the library, each with the last details the user gave it. */
export const selectPlaylists = createSelector(
  [(state: RootState) => state.playlists.items, (state: RootState) => state.playlists.pendingEdits],
  (playlists, edits): Playlist[] => {
    if (edits.length === 0) return playlists;
    const lastEdits = new Map(edits.map((edit) => [edit.playlistId, edit]));
    return playlists.map((playlist) => {
      const edit = lastEdits.get(playlist.id);
      return edit ? { ...playlist, name: edit.name, description: edit.description } : playlist;
    });
  }
);
export const selectPlaylistsInCreation = (state: RootState) => state.playlists.inCreation;
export const selectPlaylistsStatus = (state: RootState) => state.playlists.status;
export const selectHasMorePlaylists = (state: RootState) => hasMorePages(state.playlists);
export const selectPlaylist = (state: RootState, playlistId: string) =>
  selectPlaylists(state).find(({ id }) => id === playlistId);

/** Whether an edit of the playlist made before this one waits for Spotify. */
export const selectHasEarlierEdit = (state: RootState, playlistId: string, key: string) => {
  const edits = state.playlists.pendingEdits.filter((edit) => edit.playlistId === playlistId);
  return edits.length > 0 && edits[0].key !== key;
};

export const selectTracksList = (state: RootState) => state.playlistTracks;

const NO_TRACKS: Track[] = [];

/** Whether a removal from the playlist waits for Spotify. */
export const selectIsRemovingFrom = (state: RootState, playlistId: string) =>
  state.playlistTracks.pendingRemovals.some((removal) => removal.playlistId === playlistId);

/** Whether an addition to the playlist or a removal from it waits for Spotify. */
export const selectIsChanging = (state: RootState, playlistId: string) =>
  state.playlistTracks.pendingAdditions.some((addition) => addition.playlistId === playlistId) ||
  selectIsRemovingFrom(state, playlistId);

/** Whether a move in the playlist waits for Spotify. */
export const selectIsMovingIn = (state: RootState, playlistId: string) =>
  state.playlistTracks.pendingMoves.some((move) => move.playlistId === playlistId);

/** The key of the first move in the playlist that waits for Spotify. */
export const selectFirstMoveKey = (state: RootState, playlistId: string) =>
  state.playlistTracks.pendingMoves.find((move) => move.playlistId === playlistId)?.key;

/** Whether the move still waits for Spotify: it is taken back with an earlier one that fails. */
export const selectIsMovePending = (state: RootState, key: string) =>
  state.playlistTracks.pendingMoves.some((move) => move.key === key);

/** Whether a page of the playlist is on its way. */
export const selectIsFetchingFrom = (state: RootState, playlistId: string) =>
  state.playlistTracks.playlistId === playlistId && state.playlistTracks.isFetching;

/** Whether an addition of the track to the playlist waits for Spotify. */
export const selectIsAdding = (state: RootState, playlistId: string, uri: string) =>
  state.playlistTracks.pendingAdditions.some(
    (addition) => addition.playlistId === playlistId && addition.track.uri === uri
  );

/** The URIs being removed from a playlist. */
const selectRemovedUris = createSelector(
  [
    (state: RootState) => state.playlistTracks.pendingRemovals,
    (_: RootState, playlistId: string) => playlistId
  ],
  (removals, playlistId) =>
    new Set(
      removals.filter((removal) => removal.playlistId === playlistId).map(({ track }) => track.uri)
    )
);

/** The tracks of the open playlist, without those being removed. */
const selectShownTracks = createSelector(
  [selectTracksList, selectRemovedUris],
  ({ items }, removed) =>
    removed.size === 0 ? items : items.filter(({ uri }) => !removed.has(uri))
);

/**
 * The tracks of a playlist, without those being removed. The state may still hold those of the
 * previous one.
 */
export const selectPlaylistTracks = createSelector(
  [selectTracksList, selectShownTracks, (_: RootState, playlistId: string) => playlistId],
  (list, shown, playlistId) =>
    list.playlistId === playlistId
      ? {
          tracks: shown,
          status: list.status,
          hasMore: hasMorePages(list),
          isDenied: list.isDenied
        }
      : { tracks: NO_TRACKS, status: RequestStatus.IDLE, hasMore: false, isDenied: false }
);

/**
 * The tracks a playlist holds, as far as it is loaded, and those being added to it. A track being
 * removed still counts until Spotify confirms it, so that it is not added again in the meantime.
 */
export const selectAddedUris = createSelector(
  [selectTracksList, (_: RootState, playlistId: string) => playlistId],
  (list, playlistId) => {
    const tracks = list.playlistId === playlistId ? list.items : NO_TRACKS;
    const pending = list.pendingAdditions.filter((addition) => addition.playlistId === playlistId);
    return new Set([...tracks, ...pending.map(({ track }) => track)].map(({ uri }) => uri));
  }
);
