import { createSlice, PayloadAction } from "@reduxjs/toolkit";

import {
  idleRequest,
  RequestState,
  setRequestError,
  setRequestPending,
  setRequestSuccess
} from "@/store/toolkit";
import type { Track } from "@/types/models";

/** The tracks of the open playlist. */
export interface PlaylistTracksState extends RequestState {
  playlistId?: string;
  /** In the order of the playlist. */
  items: Track[];
  /** Spotify refused to give the tracks, so trying again is of no use. */
  isDenied: boolean;
}

const initialState: PlaylistTracksState = { ...idleRequest, items: [], isDenied: false };

const tracksSlice = createSlice({
  name: "playlistTracks",
  initialState,
  reducers: {
    loadPlaylistTracks: (state, action: PayloadAction<string>) => {
      setRequestPending(state);
      state.playlistId = action.payload;
      state.items = [];
      state.isDenied = false;
    },
    closePlaylistTracks: () => initialState,
    playlistTracksLoaded: (state, action: PayloadAction<Track[]>) => {
      setRequestSuccess(state);
      state.items = action.payload;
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
  closePlaylistTracks,
  playlistTracksLoaded,
  playlistTracksFailed
} = tracksSlice.actions;

export default tracksSlice.reducer;
