import { createAction, createSlice, PayloadAction } from "@reduxjs/toolkit";

import type { NewPlaylist } from "@/services/spotify";
import {
  addPage,
  emptyList,
  type PaginatedState,
  setPagePending,
  setRequestError
} from "@/store/toolkit";
import type { Playlist } from "@/types/models";
import type { ListPage } from "@/types/pagination";

/** A playlist that Spotify has not confirmed yet. Until then it has no ID, only a local key. */
export interface PlaylistInCreation {
  key: string;
  name: string;
}

/** The library, in Spotify's order. */
export interface PlaylistsState extends PaginatedState<Playlist> {
  /** The most recent first. */
  inCreation: PlaylistInCreation[];
}

const initialState: PlaylistsState = { ...emptyList, inCreation: [] };

const removeInCreation = (state: PlaylistsState, key: string) => {
  state.inCreation = state.inCreation.filter((playlist) => playlist.key !== key);
};

/** Asks for a new playlist. The saga turns it into the `creation…` actions below. */
export const createPlaylist = createAction<NewPlaylist>("playlists/createPlaylist");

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
    },
    creationStarted: (state, action: PayloadAction<PlaylistInCreation>) => {
      state.inCreation.unshift(action.payload);
    },
    creationConfirmed: (
      state,
      { payload: { key, playlist } }: PayloadAction<{ key: string; playlist: Playlist }>
    ) => {
      removeInCreation(state, key);
      // A page of the library loaded in the meantime may already hold it.
      state.items = [playlist, ...state.items.filter(({ id }) => id !== playlist.id)];
    },
    creationFailed: (state, action: PayloadAction<string>) => {
      removeInCreation(state, action.payload);
    }
  }
});

export const {
  loadPlaylists,
  playlistsLoaded,
  playlistsFailed,
  creationStarted,
  creationConfirmed,
  creationFailed
} = playlistsSlice.actions;

export default playlistsSlice.reducer;
