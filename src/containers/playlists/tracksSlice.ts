import { createSlice, PayloadAction } from "@reduxjs/toolkit";

import type { PlaylistTracksPage } from "@/services/spotify";
import {
  addPage,
  emptyList,
  hasMorePages,
  type PaginatedState,
  setPagePending,
  setRequestError
} from "@/store/toolkit";
import type { Track } from "@/types/models";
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
  /**
   * The positions in the open playlist of the loaded items that the app leaves out, in order: a
   * move is sent to Spotify by position.
   */
  hidden: number[];
  /** The moves Spotify has not confirmed yet, in the order they were made. */
  pendingMoves: TrackMove[];
  /** The version of the items of the open playlist that the loaded tracks and changes are in. */
  snapshotId?: string;
}

/** A track moved to another position of the open playlist, before Spotify confirms it. */
export interface TrackMove {
  /** Tells it from the other moves. */
  key: string;
  playlistId: string;
  track: Track;
  /** Its index in the loaded tracks, before the move. */
  from: number;
  /** Its index in the loaded tracks, after the move. */
  to: number;
  /** Its position in the playlist. */
  rangeStart: number;
  /** The position it goes before, as the playlist is before the move. */
  insertBefore: number;
  /** It is in the tracks of the open playlist, not in tracks loaded from Spotify since. */
  isListed: boolean;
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
  pendingRemovals: [],
  hidden: [],
  pendingMoves: []
};

/** Forgets the tracks, but not the changes Spotify has not confirmed yet. */
const unlist = ({
  pendingAdditions,
  pendingRemovals,
  pendingMoves
}: PlaylistTracksState): PlaylistTracksState => ({
  ...initialState,
  pendingAdditions: pendingAdditions.map((addition) => ({ ...addition, isListed: false })),
  pendingRemovals,
  pendingMoves: pendingMoves.map((move) => ({ ...move, isListed: false }))
});

/** The position in the playlist of the loaded track at `index`, given the hidden positions. */
export const positionOf = (hidden: number[], index: number) => {
  let position = index;
  for (const hiddenPosition of hidden) {
    if (hiddenPosition > position) break;
    position += 1;
  }
  return position;
};

/** The hidden positions once the item at `rangeStart` has moved before `insertBefore`. */
const moveHidden = (hidden: number[], rangeStart: number, insertBefore: number) =>
  insertBefore > rangeStart
    ? hidden.map((position) =>
        position > rangeStart && position < insertBefore ? position - 1 : position
      )
    : hidden.map((position) =>
        position >= insertBefore && position < rangeStart ? position + 1 : position
      );

const moveItem = (items: Track[], from: number, to: number) => {
  const [track] = items.splice(from, 1);
  items.splice(to, 0, track);
};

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
    playlistTracksLoaded: (state, action: PayloadAction<PlaylistTracksPage>) => {
      addPage(state, action.payload);
      state.hidden.push(...action.payload.hidden);
      // A change confirmed while the first page was on its way has a newer one.
      state.snapshotId ??= action.payload.snapshotId;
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
      // The hidden items after a removed one move back.
      const removed = state.items.flatMap(({ uri }, index) =>
        uri === payload.track.uri ? [positionOf(state.hidden, index)] : []
      );
      state.hidden = state.hidden.map(
        (position) => position - removed.filter((before) => before < position).length
      );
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
    },
    /** Spotify has confirmed a change to the items of a playlist, which gave them a new version. */
    snapshotChanged: (
      state,
      { payload }: PayloadAction<{ playlistId: string; snapshotId: string }>
    ) => {
      if (state.playlistId === payload.playlistId) state.snapshotId = payload.snapshotId;
    },
    /** The track moves at once. */
    trackMoveStarted: (state, { payload }: PayloadAction<TrackMove>) => {
      state.pendingMoves.push(payload);
      if (state.playlistId !== payload.playlistId) return;
      moveItem(state.items, payload.from, payload.to);
      state.hidden = moveHidden(state.hidden, payload.rangeStart, payload.insertBefore);
    },
    trackMoveConfirmed: (state, { payload: key }: PayloadAction<string>) => {
      state.pendingMoves = state.pendingMoves.filter((move) => move.key !== key);
    },
    /**
     * Takes back the move, and those made after it in the same playlist: their positions counted on
     * it. The last one goes back first, so that each track finds the place it left.
     */
    trackMovesFailed: (state, { payload: key }: PayloadAction<string>) => {
      const start = state.pendingMoves.findIndex((move) => move.key === key);
      if (start === -1) return;
      const { playlistId } = state.pendingMoves[start];
      const undone = state.pendingMoves.filter(
        (move, index) => index >= start && move.playlistId === playlistId
      );
      const undoneKeys = new Set(undone.map((move) => move.key));
      state.pendingMoves = state.pendingMoves.filter((move) => !undoneKeys.has(move.key));
      for (const move of undone.reverse()) {
        if (!move.isListed || state.items[move.to]?.uri !== move.track.uri) continue;
        moveItem(state.items, move.to, move.from);
        const position =
          move.insertBefore > move.rangeStart ? move.insertBefore - 1 : move.insertBefore;
        const back = move.insertBefore > move.rangeStart ? move.rangeStart : move.rangeStart + 1;
        state.hidden = moveHidden(state.hidden, position, back);
      }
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
  trackRemovalFailed,
  snapshotChanged,
  trackMoveStarted,
  trackMoveConfirmed,
  trackMovesFailed
} = tracksSlice.actions;

export default tracksSlice.reducer;
