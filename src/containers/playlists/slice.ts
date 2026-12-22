import { createSlice, nanoid, type PayloadAction } from "@reduxjs/toolkit";

import type { PlaylistTracksPage } from "@/services/spotify";
import { addPage, emptyList, type PaginatedList, requestPage } from "@/store/toolkit";
import type { Playlist } from "@/types/models";
import type { ListPage } from "@/types/requests";

import {
  changePlaylists,
  changeTracks,
  type OpenPlaylist,
  type PendingChange,
  type PlaylistChange
} from "./changes";

export interface PlaylistsState {
  /** The user's playlists, in Spotify's order. */
  library: PaginatedList<Playlist>;
  open: OpenPlaylist;
  /** In the order they were made, whichever playlist is open. */
  pending: PendingChange[];
}

/** What Spotify returns for a change, if anything. */
export interface Confirmation {
  playlist?: Playlist;
  snapshotId?: string;
}

const playlistsSlice = createSlice({
  name: "playlists",
  initialState: { library: emptyList, open: emptyList, pending: [] } as PlaylistsState,
  reducers: {
    /** Loads the next page: the first one to begin with, or the one that failed. */
    loadPlaylists: ({ library }) => requestPage(library),
    playlistsLoaded: ({ library }, { payload }: PayloadAction<ListPage<Playlist>>) => {
      // The library may have changed on Spotify since the previous page, which shifts this one.
      const known = new Set(library.items.map(({ id }) => id));
      addPage(library, { ...payload, items: payload.items.filter(({ id }) => !known.has(id)) });
    },
    playlistsFailed: ({ library }) => {
      library.status = "error";
    },

    /**
     * Opens a playlist and loads all its pages, one after the other, to know every track it holds
     * (docs/ARCHITECTURE.md, API). An empty ID only closes the open one.
     */
    openPlaylist: (state, { payload: playlistId }: PayloadAction<string>) => {
      state.open = playlistId ? { ...emptyList, playlistId, status: "pending" } : emptyList;
    },
    /** Goes on from the page that failed. */
    retryTracks: ({ open }) => requestPage(open),
    tracksFetching: ({ open }) => {
      open.isFetching = true;
    },
    tracksLoaded: ({ open }, { payload }: PayloadAction<PlaylistTracksPage>) => {
      addPage(open, payload);
      // The list stays pending until its last page.
      open.status = payload.nextCursor === undefined ? "success" : "pending";
      // A change confirmed while the first page was on its way has a newer version.
      open.snapshotId ??= payload.snapshotId;
      open.isDenied = payload.isDenied;
      open.isFetching = false;
    },
    tracksFailed: ({ open }) => {
      open.status = "error";
      open.isFetching = false;
    },

    /** Shows a change at once. The saga sends it to Spotify, which confirms it or not. */
    changePlaylist: {
      prepare: (change: PlaylistChange) => ({ payload: { ...change, key: nanoid(), count: 0 } }),
      reducer: ({ open, pending }, { payload: change }: PayloadAction<PendingChange>) => {
        const shown = pending.reduce(changeTracks, open);
        const count = changeTracks(shown, change).items.length - shown.items.length;
        pending.push({ ...change, count });
      }
    },
    changeConfirmed: (
      state,
      { payload: { key, playlist, snapshotId } }: PayloadAction<Confirmation & { key: string }>
    ) => {
      const index = state.pending.findIndex((change) => change.key === key);
      const [change] = state.pending.splice(index, 1);
      const { library, open } = state;
      if (playlist) {
        // A page of the library loaded in the meantime may already hold it.
        library.items = [playlist, ...library.items.filter(({ id }) => id !== playlist.id)];
        return;
      }
      state.open = changeTracks(open, change);
      if (open.playlistId === change.playlistId) {
        state.open.snapshotId = snapshotId ?? open.snapshotId;
        // The pages loaded in the meantime may hold other copies of a removed track.
        if (change.type === "remove" && open.items.length > 0) {
          change.count = state.open.items.length - open.items.length;
        }
      }
      library.items = changePlaylists(library.items, change);
    },
    /** Also takes back the later moves in the same playlist: their positions counted on it. */
    changeFailed: (state, { payload: key }: PayloadAction<string>) => {
      const index = state.pending.findIndex((change) => change.key === key);
      const failed = state.pending[index];
      const isMove = (change: PendingChange) =>
        change.type === "move" && change.playlistId === failed.playlistId;
      state.pending = state.pending.filter(
        (change, i) => i !== index && !(i > index && isMove(failed) && isMove(change))
      );
    }
  }
});

export const {
  loadPlaylists,
  playlistsLoaded,
  playlistsFailed,
  openPlaylist,
  retryTracks,
  tracksFetching,
  tracksLoaded,
  tracksFailed,
  changePlaylist,
  changeConfirmed,
  changeFailed
} = playlistsSlice.actions;

export default playlistsSlice.reducer;
