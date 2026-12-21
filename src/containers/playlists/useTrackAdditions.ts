import { useCallback, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";
import type { Playlist, Track } from "@/types/models";
import { RequestStatus } from "@/types/requests";

import { selectAddedUris, selectPlaylistTracks } from "./selectors";
import { addTrackToPlaylist } from "./slice";
import {
  closePlaylistTracks,
  loadMorePlaylistTracks,
  loadWholePlaylistTracks
} from "./tracksSlice";

/** What the user may do with the tracks of a playlist. */
export enum PlaylistAccess {
  /** No playlist is selected. */
  NONE = "none",
  /** Only its owner can change it, as it is not collaborative. */
  READ_ONLY = "read-only",
  EDITABLE = "editable"
}

const accessTo = (playlist: Playlist | undefined, userId: string | undefined) => {
  if (!playlist) return PlaylistAccess.NONE;
  const isEditable = playlist.isCollaborative || playlist.ownerId === userId;
  return isEditable ? PlaylistAccess.EDITABLE : PlaylistAccess.READ_ONLY;
};

/**
 * Adds tracks to a playlist the user can edit. Its tracks all load in the background, to know which
 * ones it already holds: `status` is a success only once they have, and `retry` goes on from a page
 * that failed, unless `isDenied`. An added track is in it at once, and taken back if Spotify
 * rejects it.
 */
export const useTrackAdditions = (playlist: Playlist | undefined, userId: string | undefined) => {
  const dispatch = useAppDispatch();
  const access = accessTo(playlist, userId);
  const playlistId = access === PlaylistAccess.EDITABLE ? playlist?.id : undefined;
  const list = useAppSelector((state) => selectPlaylistTracks(state, playlistId ?? ""));

  useEffect(() => {
    if (playlistId === undefined) return;
    dispatch(loadWholePlaylistTracks(playlistId));
    return () => void dispatch(closePlaylistTracks());
  }, [dispatch, playlistId]);

  const addedUris = useAppSelector((state) => selectAddedUris(state, playlistId ?? ""));
  const isComplete = list.status === RequestStatus.SUCCESS && !list.hasMore;
  const hasFailed = list.status === RequestStatus.ERROR;
  const status = isComplete
    ? RequestStatus.SUCCESS
    : hasFailed
      ? RequestStatus.ERROR
      : RequestStatus.PENDING;

  const add = useCallback(
    (track: Track) => {
      if (playlistId !== undefined) dispatch(addTrackToPlaylist({ playlistId, track }));
    },
    [dispatch, playlistId]
  );
  const retry = useCallback(() => void dispatch(loadMorePlaylistTracks()), [dispatch]);

  // Trying again is of no use.
  const { isDenied } = list;
  return { access, status, isDenied, addedUris, add, retry };
};
