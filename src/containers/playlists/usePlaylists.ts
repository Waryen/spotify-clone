import { useCallback, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";

import { selectPlaylists, selectPlaylistsStatus } from "./selectors";
import { loadPlaylists } from "./slice";

/** Loads the playlists of the user when the component mounts. `reload` loads them again. */
export const usePlaylists = () => {
  const dispatch = useAppDispatch();
  const playlists = useAppSelector(selectPlaylists);
  const status = useAppSelector(selectPlaylistsStatus);
  const reload = useCallback(() => void dispatch(loadPlaylists()), [dispatch]);

  useEffect(reload, [reload]);

  return { playlists, status, reload };
};
