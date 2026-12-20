import { useCallback, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";

import { selectPlaylistTracks } from "./selectors";
import { closePlaylistTracks, loadMorePlaylistTracks, loadPlaylistTracks } from "./tracksSlice";

/**
 * The tracks of a playlist while it is open. The first page loads at once, and `loadMore` loads the
 * next one, or the one that failed.
 */
export const usePlaylistTracks = (playlistId: string) => {
  const dispatch = useAppDispatch();
  const list = useAppSelector((state) => selectPlaylistTracks(state, playlistId));
  const loadMore = useCallback(() => void dispatch(loadMorePlaylistTracks()), [dispatch]);

  useEffect(() => {
    dispatch(loadPlaylistTracks(playlistId));
    return () => void dispatch(closePlaylistTracks());
  }, [dispatch, playlistId]);

  return { ...list, loadMore };
};
