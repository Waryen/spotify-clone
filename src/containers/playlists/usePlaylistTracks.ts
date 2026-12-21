import { useCallback, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";
import { RequestStatus } from "@/types/requests";

import { selectPlaylistTracks } from "./selectors";
import { closePlaylistTracks, loadMorePlaylistTracks, loadPlaylistTracks } from "./tracksSlice";

/**
 * The tracks of a playlist while it is open. The first page loads at once, and `loadMore` loads the
 * next one, or the one that failed. When every loaded track is being removed, the next page loads
 * without being asked, as there is nothing to scroll to.
 */
export const usePlaylistTracks = (playlistId: string) => {
  const dispatch = useAppDispatch();
  const list = useAppSelector((state) => selectPlaylistTracks(state, playlistId));
  const loadMore = useCallback(() => void dispatch(loadMorePlaylistTracks()), [dispatch]);

  useEffect(() => {
    dispatch(loadPlaylistTracks(playlistId));
    return () => void dispatch(closePlaylistTracks());
  }, [dispatch, playlistId]);

  const isEmptySoFar =
    list.tracks.length === 0 && list.hasMore && list.status === RequestStatus.SUCCESS;
  useEffect(() => {
    if (isEmptySoFar) loadMore();
  }, [isEmptySoFar, loadMore]);

  return { ...list, loadMore };
};
