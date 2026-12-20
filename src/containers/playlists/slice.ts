import { createSlice, PayloadAction } from "@reduxjs/toolkit";

import {
  addPage,
  emptyList,
  type PaginatedState,
  setPagePending,
  setRequestError
} from "@/store/toolkit";
import type { Playlist } from "@/types/models";
import type { ListPage } from "@/types/pagination";

/** The library, in Spotify's order. */
export type PlaylistsState = PaginatedState<Playlist>;

const initialState: PlaylistsState = emptyList;

const playlistsSlice = createSlice({
  name: "playlists",
  initialState,
  reducers: {
    /** Loads the next page: the first one to begin with, or the one that failed. */
    loadPlaylists: (state) => {
      setPagePending(state);
    },
    playlistsLoaded: (state, { payload }: PayloadAction<ListPage<Playlist>>) => {
      // The library may have changed on Spotify since the previous page, which shifts this one.
      const known = new Set(state.items.map(({ id }) => id));
      const items = payload.items.filter(({ id }) => !known.has(id));
      addPage(state, { ...payload, items });
    },
    playlistsFailed: (state, action: PayloadAction<string>) => {
      setRequestError(state, action.payload);
    }
  }
});

export const { loadPlaylists, playlistsLoaded, playlistsFailed } = playlistsSlice.actions;

export default playlistsSlice.reducer;
