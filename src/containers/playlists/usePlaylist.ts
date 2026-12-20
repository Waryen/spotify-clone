import { useCallback } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";

import { selectPlaylist, selectPlaylistsStatus } from "./selectors";
import { loadPlaylists } from "./slice";

/**
 * A playlist of the library, if it is there. `usePlaylists` loads the library, whose `status` this
 * returns; `reload` loads it again.
 */
export const usePlaylist = (playlistId: string) => {
  const dispatch = useAppDispatch();
  const playlist = useAppSelector((state) => selectPlaylist(state, playlistId));
  const status = useAppSelector(selectPlaylistsStatus);
  const reload = useCallback(() => void dispatch(loadPlaylists()), [dispatch]);

  return { playlist, status, reload };
};
