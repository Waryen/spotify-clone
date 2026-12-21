import { createSlice, PayloadAction } from "@reduxjs/toolkit";

import {
  addPage,
  emptyList,
  hasMorePages,
  type PaginatedState,
  setPagePending,
  setRequestError
} from "@/store/toolkit";
import type { Track } from "@/types/models";
import type { ListPage } from "@/types/pagination";
import { RequestStatus } from "@/types/requests";

/** The tracks of the open playlist, in its order. */
export interface PlaylistTracksState extends PaginatedState<Track> {
  playlistId?: string;
  /** Spotify refused to give the tracks, so trying again is of no use. */
  isDenied: boolean;
  /**
   * The additions Spotify has not confirmed yet, to any playlist. They outlast the open playlist:
   * one reloaded in the meantime may not hold them yet.
   */
  pendingAdditions: PendingAddition[];
}

/** A track added to a playlist before Spotify confirms it. */
export interface TrackAddition {
  playlistId: string;
  track: Track;
}

interface PendingAddition extends TrackAddition {
  /** It is the last item of the open playlist, not a copy loaded from Spotify. */
  isListed: boolean;
}

const initialState: PlaylistTracksState = { ...emptyList, isDenied: false, pendingAdditions: [] };

/** Forgets the tracks, but not the additions Spotify has not confirmed yet. */
const unlist = ({ pendingAdditions }: PlaylistTracksState): PlaylistTracksState => ({
  ...initialState,
  pendingAdditions: pendingAdditions.map((addition) => ({ ...addition, isListed: false }))
});

const openPlaylist = (playlistId: string, previous: PlaylistTracksState) => {
  const state: PlaylistTracksState = { ...unlist(previous), playlistId };
  setPagePending(state);
  return state;
};

/** Every track of the playlist is loaded, so one can be put last. */
const isCompleteFor = (state: PlaylistTracksState, playlistId: string) =>
  state.playlistId === playlistId && state.status === RequestStatus.SUCCESS && !hasMorePages(state);

/** Returns the addition it removes. */
const removePending = (state: PlaylistTracksState, { playlistId, track }: TrackAddition) => {
  const index = state.pendingAdditions.findIndex(
    (addition) => addition.playlistId === playlistId && addition.track.uri === track.uri
  );
  return index === -1 ? undefined : state.pendingAdditions.splice(index, 1)[0];
};

const tracksSlice = createSlice({
  name: "playlistTracks",
  initialState,
  reducers: {
    /** Opens a playlist and loads its first page. */
    loadPlaylistTracks: (state, action: PayloadAction<string>) =>
      openPlaylist(action.payload, state),
    /**
     * Opens a playlist and loads all its pages, one after the other, to know every track it holds
     * (docs/ARCHITECTURE.md, API). `loadMorePlaylistTracks` goes on from a page that failed.
     */
    loadWholePlaylistTracks: (state, action: PayloadAction<string>) =>
      openPlaylist(action.payload, state),
    /** Loads the next page of the open playlist, or the one that failed. */
    loadMorePlaylistTracks: (state) => {
      setPagePending(state);
    },
    closePlaylistTracks: (state) => unlist(state),
    playlistTracksLoaded: (state, action: PayloadAction<ListPage<Track>>) => {
      addPage(state, action.payload);
    },
    playlistTracksFailed: (
      state,
      action: PayloadAction<{ message: string; isDenied: boolean }>
    ) => {
      setRequestError(state, action.payload.message);
      state.isDenied = action.payload.isDenied;
    },
    /** The track goes last, as Spotify adds it there. */
    trackAdditionStarted: (state, { payload }: PayloadAction<TrackAddition>) => {
      const isListed = isCompleteFor(state, payload.playlistId);
      state.pendingAdditions.push({ ...payload, isListed });
      if (isListed) state.items.push(payload.track);
    },
    /** A playlist reloaded in the meantime may not hold the track yet. */
    trackAdditionConfirmed: (state, { payload }: PayloadAction<TrackAddition>) => {
      removePending(state, payload);
      const isMissing = !state.items.some(({ uri }) => uri === payload.track.uri);
      if (isMissing && isCompleteFor(state, payload.playlistId)) state.items.push(payload.track);
    },
    /** Takes back that addition only: other tracks may have been added after it. */
    trackAdditionFailed: (state, { payload }: PayloadAction<TrackAddition>) => {
      // A playlist reloaded in the meantime holds only what Spotify has.
      if (!removePending(state, payload)?.isListed) return;
      const index = state.items.findLastIndex(({ uri }) => uri === payload.track.uri);
      if (index !== -1) state.items.splice(index, 1);
    }
  }
});

export const {
  loadPlaylistTracks,
  loadWholePlaylistTracks,
  loadMorePlaylistTracks,
  closePlaylistTracks,
  playlistTracksLoaded,
  playlistTracksFailed,
  trackAdditionStarted,
  trackAdditionConfirmed,
  trackAdditionFailed
} = tracksSlice.actions;

export default tracksSlice.reducer;
