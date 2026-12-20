import { createSlice, PayloadAction } from "@reduxjs/toolkit";

import {
  addPage,
  emptyList,
  type PaginatedState,
  setPagePending,
  setRequestError
} from "@/store/toolkit";
import type { Track } from "@/types/models";
import type { ListPage } from "@/types/pagination";

/** The tracks of the open playlist, in its order. */
export interface PlaylistTracksState extends PaginatedState<Track> {
  playlistId?: string;
  /** Spotify refused to give the tracks, so trying again is of no use. */
  isDenied: boolean;
}

const initialState: PlaylistTracksState = { ...emptyList, isDenied: false };

const tracksSlice = createSlice({
  name: "playlistTracks",
  initialState,
  reducers: {
    /** Opens a playlist and loads its first page. */
    loadPlaylistTracks: (_, action: PayloadAction<string>) => {
      const state = { ...initialState, playlistId: action.payload };
      setPagePending(state);
      return state;
    },
    /** Loads the next page of the open playlist, or the one that failed. */
    loadMorePlaylistTracks: (state) => {
      setPagePending(state);
    },
    closePlaylistTracks: () => initialState,
    playlistTracksLoaded: (state, action: PayloadAction<ListPage<Track>>) => {
      addPage(state, action.payload);
    },
    playlistTracksFailed: (
      state,
      action: PayloadAction<{ message: string; isDenied: boolean }>
    ) => {
      setRequestError(state, action.payload.message);
      state.isDenied = action.payload.isDenied;
    }
  }
});

export const {
  loadPlaylistTracks,
  loadMorePlaylistTracks,
  closePlaylistTracks,
  playlistTracksLoaded,
  playlistTracksFailed
} = tracksSlice.actions;

export default tracksSlice.reducer;
