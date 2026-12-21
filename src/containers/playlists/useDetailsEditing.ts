import { useCallback } from "react";

import type { PlaylistDetails } from "@/services/spotify";
import { useAppDispatch } from "@/store/toolkit";
import type { Playlist } from "@/types/models";

import { canEditDetails } from "./access";
import { editPlaylistDetails } from "./slice";

/**
 * Renames a playlist and changes its description, if the user owns it. The new details show at
 * once, and the old ones come back if Spotify rejects them.
 */
export const useDetailsEditing = (playlist: Playlist, userId: string | undefined) => {
  const dispatch = useAppDispatch();
  const canEdit = canEditDetails(playlist, userId);
  const playlistId = playlist.id;

  const edit = useCallback(
    (details: PlaylistDetails) => void dispatch(editPlaylistDetails({ playlistId, ...details })),
    [dispatch, playlistId]
  );

  return { canEdit, edit };
};
