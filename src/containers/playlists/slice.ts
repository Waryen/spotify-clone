import { createAction, createSlice, PayloadAction } from "@reduxjs/toolkit";

import type { NewPlaylist, PlaylistDetails } from "@/services/spotify";
import {
  addPage,
  emptyList,
  type PaginatedState,
  setPagePending,
  setRequestError
} from "@/store/toolkit";
import type { Playlist } from "@/types/models";
import type { ListPage } from "@/types/pagination";

import {
  type TrackAddition,
  trackAdditionFailed,
  trackAdditionStarted,
  type TrackRemoval,
  trackRemovalConfirmed,
  trackRemovalFailed,
  trackRemovalStarted
} from "./tracksSlice";

/** A playlist that Spotify has not confirmed yet. Until then it has no ID, only a local key. */
export interface PlaylistInCreation {
  key: string;
  name: string;
}

/** New details of a playlist, to be sent to Spotify. */
export interface DetailsEdit extends PlaylistDetails {
  playlistId: string;
}

/** An edit that Spotify has not confirmed yet. Its local key tells it from the others. */
export interface PendingDetailsEdit extends DetailsEdit {
  key: string;
}

/** The library, in Spotify's order. */
export interface PlaylistsState extends PaginatedState<Playlist> {
  /** The most recent first. */
  inCreation: PlaylistInCreation[];
  /**
   * In the order they were made. The playlists show the last of theirs, and keep the details Spotify
   * has confirmed, to go back to if it rejects the others.
   */
  pendingEdits: PendingDetailsEdit[];
}

const initialState: PlaylistsState = { ...emptyList, inCreation: [], pendingEdits: [] };

const removePendingEdit = (state: PlaylistsState, key: string) => {
  state.pendingEdits = state.pendingEdits.filter((edit) => edit.key !== key);
};

const removeInCreation = (state: PlaylistsState, key: string) => {
  state.inCreation = state.inCreation.filter((playlist) => playlist.key !== key);
};

const countTracks = (state: PlaylistsState, playlistId: string, change: number) => {
  const playlist = state.items.find(({ id }) => id === playlistId);
  if (playlist?.trackCount !== undefined) playlist.trackCount += change;
};

/** Asks for a new playlist. The saga turns it into the `creation…` actions below. */
export const createPlaylist = createAction<NewPlaylist>("playlists/createPlaylist");

/** Renames a playlist and changes its description. The saga turns it into the `edit…` actions. */
export const editPlaylistDetails = createAction<DetailsEdit>("playlists/editPlaylistDetails");

/** Adds a track at the end of a playlist. The saga turns it into the `trackAddition…` actions. */
export const addTrackToPlaylist = createAction<TrackAddition>("playlists/addTrackToPlaylist");

/**
 * Removes every occurrence of a track from a playlist, as Spotify removes by URI. The saga turns it
 * into the `trackRemoval…` actions.
 */
export const removeTrackFromPlaylist = createAction<Omit<TrackRemoval, "occurrences">>(
  "playlists/removeTrackFromPlaylist"
);

/** Moves a track of the open playlist. The saga turns it into the `trackMove…` actions. */
export const moveTrackInPlaylist = createAction<TrackMoveRequest>("playlists/moveTrackInPlaylist");

/** A move of the track at index `from` of the loaded tracks of a playlist to index `to`. */
export interface TrackMoveRequest {
  playlistId: string;
  from: number;
  to: number;
}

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
    },
    editStarted: (state, action: PayloadAction<PendingDetailsEdit>) => {
      state.pendingEdits.push(action.payload);
    },
    editConfirmed: (
      state,
      { payload: { key, playlistId, name, description } }: PayloadAction<PendingDetailsEdit>
    ) => {
      removePendingEdit(state, key);
      const playlist = state.items.find(({ id }) => id === playlistId);
      if (playlist) Object.assign(playlist, { name, description });
    },
    editFailed: (state, action: PayloadAction<string>) => {
      removePendingEdit(state, action.payload);
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(trackAdditionStarted, (state, { payload }) =>
        countTracks(state, payload.playlistId, 1)
      )
      .addCase(trackAdditionFailed, (state, { payload }) =>
        countTracks(state, payload.playlistId, -1)
      )
      .addCase(trackRemovalStarted, (state, { payload }) =>
        countTracks(state, payload.playlistId, -payload.occurrences)
      )
      .addCase(trackRemovalConfirmed, (state, { payload }) =>
        countTracks(state, payload.playlistId, -payload.lateOccurrences)
      )
      .addCase(trackRemovalFailed, (state, { payload }) =>
        countTracks(state, payload.playlistId, payload.occurrences)
      );
  }
});

export const {
  loadPlaylists,
  playlistsLoaded,
  playlistsFailed,
  creationStarted,
  creationConfirmed,
  creationFailed,
  editStarted,
  editConfirmed,
  editFailed
} = playlistsSlice.actions;

export default playlistsSlice.reducer;
