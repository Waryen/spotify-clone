import { createSlice, PayloadAction } from "@reduxjs/toolkit";

import {
  idleRequest,
  RequestState,
  setRequestError,
  setRequestPending,
  setRequestSuccess
} from "@/store/toolkit";
import type { Playlist } from "@/types/models";

export interface PlaylistsState extends RequestState {
  /** In Spotify's order. */
  items: Playlist[];
}

const initialState: PlaylistsState = { ...idleRequest, items: [] };

const playlistsSlice = createSlice({
  name: "playlists",
  initialState,
  reducers: {
    loadPlaylists: (state) => {
      setRequestPending(state);
    },
    playlistsLoaded: (state, action: PayloadAction<Playlist[]>) => {
      setRequestSuccess(state);
      state.items = action.payload;
    },
    playlistsFailed: (state, action: PayloadAction<string>) => {
      setRequestError(state, action.payload);
    }
  }
});

export const { loadPlaylists, playlistsLoaded, playlistsFailed } = playlistsSlice.actions;

export default playlistsSlice.reducer;
