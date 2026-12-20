import { createSelector } from "@reduxjs/toolkit";

import type { RootState } from "@/store/store";
import type { Track } from "@/types/models";
import { RequestStatus } from "@/types/requests";

export const selectPlaylists = (state: RootState) => state.playlists.items;
export const selectPlaylistsStatus = (state: RootState) => state.playlists.status;
export const selectPlaylist = (state: RootState, playlistId: string) =>
  state.playlists.items.find(({ id }) => id === playlistId);

const NO_TRACKS: Track[] = [];

/** The tracks of a playlist. The state may still hold those of the previous one. */
export const selectPlaylistTracks = createSelector(
  [(state: RootState) => state.playlistTracks, (_: RootState, playlistId: string) => playlistId],
  ({ playlistId: loadedId, items, status, isDenied }, playlistId) =>
    loadedId === playlistId
      ? { tracks: items, status, isDenied }
      : { tracks: NO_TRACKS, status: RequestStatus.IDLE, isDenied: false }
);
