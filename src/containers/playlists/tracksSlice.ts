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
  /** A page has been asked for and Spotify has not answered yet. */
  isFetching: boolean;
  /**
   * The additions Spotify has not confirmed yet, to any playlist. They outlast the open playlist:
   * one reloaded in the meantime may not hold them yet.
   */
  pendingAdditions: PendingAddition[];
  /**
   * The removals Spotify has not confirmed yet, to any playlist. Their tracks stay in `items`, out
   * of sight, so that a rejected one goes back where it was.
   */
  pendingRemovals: TrackRemoval[];
}

/** A track added to a playlist before Spotify confirms it. */
export interface TrackAddition {
  playlistId: string;
  track: Track;
}

/** A track removed from a playlist, every time it is in it, before Spotify confirms it. */
export interface TrackRemoval {
  playlistId: string;
  track: Track;
  /** How many times the loaded tracks of the playlist hold it. */
  occurrences: number;
}

/** A removal Spotify has confirmed. */
export interface TrackRemovalConfirmation extends TrackRemoval {
  /**
   * The copies loaded while it was pending, less those taken back: a page brings more, a failed
   * addition takes one back. They were not counted when it started.
   */
  lateOccurrences: number;
}

interface PendingAddition extends TrackAddition {
  /** It is the last item of the open playlist, not a copy loaded from Spotify. */
  isListed: boolean;
}

const initialState: PlaylistTracksState = {
  ...emptyList,
  isDenied: false,
  isFetching: false,
  pendingAdditions: [],
  pendingRemovals: []
};

/** Forgets the tracks, but not the changes Spotify has not confirmed yet. */
const unlist = ({
  pendingAdditions,
  pendingRemovals
}: PlaylistTracksState): PlaylistTracksState => ({
  ...initialState,
  pendingAdditions: pendingAdditions.map((addition) => ({ ...addition, isListed: false })),
  pendingRemovals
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

const removeRemoval = (state: PlaylistTracksState, { playlistId, track }: TrackRemoval) => {
  const index = state.pendingRemovals.findIndex(
    (removal) => removal.playlistId === playlistId && removal.track.uri === track.uri
  );
  if (index !== -1) state.pendingRemovals.splice(index, 1);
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
    /** The page asked for is on its way. */
    playlistTracksFetching: (state) => {
      state.isFetching = true;
    },
    playlistTracksLoaded: (state, action: PayloadAction<ListPage<Track>>) => {
      addPage(state, action.payload);
      state.isFetching = false;
    },
    playlistTracksFailed: (
      state,
      action: PayloadAction<{ message: string; isDenied: boolean }>
    ) => {
      setRequestError(state, action.payload.message);
      state.isDenied = action.payload.isDenied;
      state.isFetching = false;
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
    },
    /** Its tracks stay, out of sight, until Spotify confirms the removal. */
    trackRemovalStarted: (state, { payload }: PayloadAction<TrackRemoval>) => {
      state.pendingRemovals.push(payload);
    },
    trackRemovalConfirmed: (state, { payload }: PayloadAction<TrackRemovalConfirmation>) => {
      removeRemoval(state, payload);
      if (state.playlistId !== payload.playlistId) return;
      const items = state.items.filter(({ uri }) => uri !== payload.track.uri);
      // Spotify's offsets have moved back by as many items as were removed before the next page.
      if (state.nextCursor !== undefined) {
        state.nextCursor -= state.items.length - items.length;
      }
      state.items = items;
    },
    /** Its tracks show again, where they were. */
    trackRemovalFailed: (state, { payload }: PayloadAction<TrackRemoval>) => {
      removeRemoval(state, payload);
    }
  }
});

export const {
  loadPlaylistTracks,
  loadWholePlaylistTracks,
  loadMorePlaylistTracks,
  closePlaylistTracks,
  playlistTracksFetching,
  playlistTracksLoaded,
  playlistTracksFailed,
  trackAdditionStarted,
  trackAdditionConfirmed,
  trackAdditionFailed,
  trackRemovalStarted,
  trackRemovalConfirmed,
  trackRemovalFailed
} = tracksSlice.actions;

export default tracksSlice.reducer;
