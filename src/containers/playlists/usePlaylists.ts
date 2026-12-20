import { useCallback, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";
import { RequestStatus } from "@/types/requests";

import { selectHasMorePlaylists, selectPlaylists, selectPlaylistsStatus } from "./selectors";
import { loadPlaylists } from "./slice";

/**
 * The playlists of the user. The first page loads when the component mounts, and `loadMore` loads
 * the next one, or the one that failed.
 */
export const usePlaylists = () => {
  const dispatch = useAppDispatch();
  const playlists = useAppSelector(selectPlaylists);
  const status = useAppSelector(selectPlaylistsStatus);
  const hasMore = useAppSelector(selectHasMorePlaylists);
  const loadMore = useCallback(() => void dispatch(loadPlaylists()), [dispatch]);

  useEffect(() => {
    if (status === RequestStatus.IDLE) loadMore();
  }, [status, loadMore]);

  return { playlists, status, hasMore, loadMore };
};
