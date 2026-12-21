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

/** The tracks of a playlist. The state may still hold those of the previous one. */
export const selectPlaylistTracks = createSelector(
  [selectTracksList, (_: RootState, playlistId: string) => playlistId],
  (list, playlistId) =>
    list.playlistId === playlistId
      ? {
          tracks: list.items,
          status: list.status,
          hasMore: hasMorePages(list),
          isDenied: list.isDenied
        }
      : { tracks: NO_TRACKS, status: RequestStatus.IDLE, hasMore: false, isDenied: false }
);

/** The tracks a playlist holds, as far as it is loaded, and those being added to it. */
export const selectAddedUris = createSelector(
  [selectTracksList, (_: RootState, playlistId: string) => playlistId],
  (list, playlistId) => {
    const tracks = list.playlistId === playlistId ? list.items : NO_TRACKS;
    const pending = list.pendingAdditions.filter((addition) => addition.playlistId === playlistId);
    return new Set([...tracks, ...pending.map(({ track }) => track)].map(({ uri }) => uri));
  }
);
