import { useCallback } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";
import type { Playlist } from "@/types/models";

import { accessTo, PlaylistAccess } from "./access";
import { selectIsChanging } from "./selectors";
import { moveTrackInPlaylist } from "./slice";

/**
 * Moves the tracks of a playlist, if the user can edit it, among those loaded so far. `move` takes
 * indexes in the playlist's own order. A moved track goes there at once, and back if Spotify
 * rejects the move. While an addition or a removal waits for Spotify, `isBusy` and moves are
 * ignored.
 */
export const useTrackMoves = (playlist: Playlist, userId: string | undefined) => {
  const dispatch = useAppDispatch();
  const canMove = accessTo(playlist, userId) === PlaylistAccess.EDITABLE;
  const playlistId = playlist.id;
  const isBusy = useAppSelector((state) => selectIsChanging(state, playlistId));

  const move = useCallback(
    (from: number, to: number) => void dispatch(moveTrackInPlaylist({ playlistId, from, to })),
    [dispatch, playlistId]
  );

  return { canMove, isBusy, move };
};
