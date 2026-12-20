import { useCallback, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";

import { selectPlaylistTracks } from "./selectors";
import { closePlaylistTracks, loadPlaylistTracks } from "./tracksSlice";

/** Loads the tracks of a playlist while it is open. `reload` loads them again. */
export const usePlaylistTracks = (playlistId: string) => {
  const dispatch = useAppDispatch();
  const { tracks, status, isDenied } = useAppSelector((state) =>
    selectPlaylistTracks(state, playlistId)
  );
  const reload = useCallback(
    () => void dispatch(loadPlaylistTracks(playlistId)),
    [dispatch, playlistId]
  );

  useEffect(() => {
    reload();
    return () => void dispatch(closePlaylistTracks());
  }, [dispatch, reload]);

  return { tracks, status, isDenied, reload };
};
