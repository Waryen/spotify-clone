import { useCallback } from "react";

import { useAppDispatch } from "@/store/toolkit";
import type { Playlist, Track } from "@/types/models";

import { accessTo, PlaylistAccess } from "./access";
import { removeTrackFromPlaylist } from "./slice";

/**
 * Removes tracks from a playlist, if the user can edit it. A removed track leaves the playlist at
 * once, every time it is in it, and goes back where it was if Spotify rejects the removal.
 */
export const useTrackRemovals = (playlist: Playlist, userId: string | undefined) => {
  const dispatch = useAppDispatch();
  const canRemove = accessTo(playlist, userId) === PlaylistAccess.EDITABLE;
  const playlistId = playlist.id;

  const remove = useCallback(
    (track: Track) => void dispatch(removeTrackFromPlaylist({ playlistId, track })),
    [dispatch, playlistId]
  );

  return { canRemove, remove };
};
