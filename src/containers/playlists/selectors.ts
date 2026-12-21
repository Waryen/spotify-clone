import { createSelector } from "@reduxjs/toolkit";

import type { RootState } from "@/store/store";
import { hasMorePages } from "@/store/toolkit";
import type { Track } from "@/types/models";
import { RequestStatus } from "@/types/requests";

export const selectPlaylistsList = (state: RootState) => state.playlists;
export const selectPlaylists = (state: RootState) => state.playlists.items;
export const selectPlaylistsInCreation = (state: RootState) => state.playlists.inCreation;
export const selectPlaylistsStatus = (state: RootState) => state.playlists.status;
export const selectHasMorePlaylists = (state: RootState) => hasMorePages(state.playlists);
export const selectPlaylist = (state: RootState, playlistId: string) =>
  state.playlists.items.find(({ id }) => id === playlistId);

export const selectTracksList = (state: RootState) => state.playlistTracks;

const NO_TRACKS: Track[] = [];

/** Whether a removal from the playlist waits for Spotify. */
export const selectIsRemovingFrom = (state: RootState, playlistId: string) =>
  state.playlistTracks.pendingRemovals.some((removal) => removal.playlistId === playlistId);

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
