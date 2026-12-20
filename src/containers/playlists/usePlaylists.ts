import { useCallback, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";
import { RequestStatus } from "@/types/requests";

import {
  selectHasMorePlaylists,
  selectPlaylists,
  selectPlaylistsInCreation,
  selectPlaylistsStatus
} from "./selectors";
import { loadPlaylists } from "./slice";

/**
 * The playlists of the user. The first page loads when the component mounts, and `loadMore` loads
 * the next one, or the one that failed. `playlistsInCreation` go on top of the others.
 */
export const usePlaylists = () => {
  const dispatch = useAppDispatch();
  const playlists = useAppSelector(selectPlaylists);
  const playlistsInCreation = useAppSelector(selectPlaylistsInCreation);
  const status = useAppSelector(selectPlaylistsStatus);
  const hasMore = useAppSelector(selectHasMorePlaylists);
  const loadMore = useCallback(() => void dispatch(loadPlaylists()), [dispatch]);

  useEffect(() => {
    if (status === RequestStatus.IDLE) loadMore();
  }, [status, loadMore]);

  return { playlists, playlistsInCreation, status, hasMore, loadMore };
};
