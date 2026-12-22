import { createSelector } from "@reduxjs/toolkit";
import { useCallback, useEffect, useMemo } from "react";

import type { RootState } from "@/store/store";
import { hasMorePages, useAppDispatch, useAppSelector } from "@/store/toolkit";
import type { PlaylistDetails, Track } from "@/types/models";
import type { RequestStatus } from "@/types/requests";

import { changePlaylists, changeTracks } from "./changes";
import { changePlaylist, loadPlaylists, openPlaylist, retryTracks } from "./slice";

const selectOpen = (state: RootState) => state.playlists.open;
const selectPending = (state: RootState) => state.playlists.pending;

/** The library, as the pending changes leave it. */
const selectPlaylists = createSelector(
  [(state: RootState) => state.playlists.library.items, selectPending],
  (playlists, pending) => pending.reduce(changePlaylists, playlists)
);

/** The playlists Spotify has not confirmed yet, the most recent first. They have no ID to open. */
const selectCreations = createSelector([selectPending], (pending) =>
  pending
    .flatMap((change) =>
      change.type === "create" ? [{ key: change.key, name: change.details.name }] : []
    )
    .reverse()
);

/** The open playlist, as far as it is loaded and as the pending changes leave it. */
const selectTracks = createSelector([selectOpen, selectPending], (open, pending) => {
  const { items } = pending.reduce(changeTracks, open);
  const changes = pending.filter(({ playlistId }) => playlistId === open.playlistId);
  const additions = changes.flatMap((change) => (change.type === "add" ? [change.track] : []));
  return {
    status: open.status,
    isDenied: open.isDenied === true,
    tracks: items.filter((item) => item !== null),
    /** Where Spotify counts each track. */
    positions: items.flatMap((item, position) => (item ? [position] : [])),
    /** A track being removed is still there, so that it is not added again in the meantime. */
    addedUris: new Set([...open.items, ...additions].flatMap((item) => item?.uri ?? [])),
    isChanging: changes.some(({ type }) => type === "add" || type === "remove")
  };
});

/** Spotify does not accept line breaks in a description. */
const toDetails = ({ name, description }: PlaylistDetails): PlaylistDetails => ({
  name,
  description: description.replace(/\s*[\r\n]+\s*/g, " ").trim()
});

/**
 * The playlists of the user. The first page loads when the component mounts, and `loadMore` loads
 * the next one, or the one that failed. The `creations` go on top of the others.
 */
export const usePlaylists = () => {
  const dispatch = useAppDispatch();
  const playlists = useAppSelector(selectPlaylists);
  const creations = useAppSelector(selectCreations);
  const status = useAppSelector((state) => state.playlists.library.status);
  const hasMore = useAppSelector((state) => hasMorePages(state.playlists.library));
  const loadMore = useCallback(() => void dispatch(loadPlaylists()), [dispatch]);

  useEffect(() => {
    if (status === "idle") loadMore();
  }, [status, loadMore]);

  return { playlists, creations, status, hasMore, loadMore };
};

/** Creates a playlist: it is in the library at once, and opens when Spotify confirms it. */
export const useCreatePlaylist = () => {
  const dispatch = useAppDispatch();
  return (details: PlaylistDetails) =>
    void dispatch(changePlaylist({ type: "create", details: toDetails(details) }));
};

/**
 * A playlist of the library, if it is there, and what the user may do with it. The library loads
 * until it is found: without a playlist, `status` is a success only once it has loaded in full.
 * `retry` loads the page that failed again. Without an ID, there is no playlist to find.
 */
export const usePlaylist = (playlistId = "", userId?: string) => {
  const dispatch = useAppDispatch();
  const { playlists, status, hasMore, loadMore } = usePlaylists();
  const playlist = playlists.find(({ id }) => id === playlistId);

  const mustContinue = playlistId !== "" && !playlist && hasMore && status === "success";
  useEffect(() => {
    if (mustContinue) loadMore();
  }, [mustContinue, loadMore]);

  const isOwner = playlist !== undefined && playlist.ownerId === userId;
  return {
    playlist,
    status: mustContinue ? "pending" : status,
    retry: loadMore,
    /** Only its owner may change the details of a playlist, even when it is collaborative. */
    canEditDetails: isOwner,
    canEditTracks: isOwner || playlist?.isCollaborative === true,
    editDetails: (details: PlaylistDetails) =>
      void dispatch(changePlaylist({ type: "edit", playlistId, details: toDetails(details) }))
  };
};

/** What `usePlaylistTracks` returns until the playlist is open. */
const CLOSED = {
  status: "idle" as RequestStatus,
  isDenied: false,
  tracks: [] as Track[],
  addedUris: new Set<string>(),
  isChanging: false
};

/**
 * Opens a playlist, if there is one. Its tracks all load, page after page in the background, so that
 * they can be sorted and searched (docs/ARCHITECTURE.md, API): the status is a success only once
 * they have. After a page fails, `retry` goes on from it, unless `isDenied`.
 *
 * A change shows at once, and is taken back if Spotify rejects it. `move` takes indexes in `tracks`,
 * and must wait while the playlist `isChanging`.
 */
export const usePlaylistTracks = (playlistId = "") => {
  const dispatch = useAppDispatch();
  useEffect(() => {
    dispatch(openPlaylist(playlistId));
    return () => void dispatch(openPlaylist(""));
  }, [dispatch, playlistId]);

  const { positions, ...tracks } = useAppSelector(selectTracks);
  const actions = useMemo(
    () => ({
      add: (track: Track) => void dispatch(changePlaylist({ type: "add", playlistId, track })),
      remove: (track: Track) =>
        void dispatch(changePlaylist({ type: "remove", playlistId, track })),
      retry: () => void dispatch(retryTracks())
    }),
    [dispatch, playlistId]
  );
  const move = (from: number, to: number) => {
    const track = tracks.tracks[from];
    const positioned = { from: positions[from], to: positions[to] };
    dispatch(changePlaylist({ type: "move", playlistId, track, ...positioned }));
  };

  // The state may still hold the previous playlist.
  const isOpen = useAppSelector((state) => selectOpen(state).playlistId === playlistId);
  return { ...(isOpen ? tracks : CLOSED), ...actions, move };
};
