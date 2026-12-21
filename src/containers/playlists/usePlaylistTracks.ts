import { useCallback, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";
import { RequestStatus } from "@/types/requests";

import { selectPlaylistTracks } from "./selectors";
import {
  closePlaylistTracks,
  loadMorePlaylistTracks,
  loadWholePlaylistTracks
} from "./tracksSlice";

/**
 * The tracks of a playlist while it is open. They all load, page after page in the background, so
 * that they can be sorted (docs/ARCHITECTURE.md, API): `isComplete` once they have. After a page
 * fails, `loadMore` goes on from it.
 */
export const usePlaylistTracks = (playlistId: string) => {
  const dispatch = useAppDispatch();
  const list = useAppSelector((state) => selectPlaylistTracks(state, playlistId));
  const loadMore = useCallback(() => void dispatch(loadMorePlaylistTracks()), [dispatch]);

  useEffect(() => {
    dispatch(loadWholePlaylistTracks(playlistId));
    return () => void dispatch(closePlaylistTracks());
  }, [dispatch, playlistId]);

  const isComplete = list.status === RequestStatus.SUCCESS && !list.hasMore;
  return { ...list, isComplete, loadMore };
};
