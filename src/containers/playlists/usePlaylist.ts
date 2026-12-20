import { useCallback, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";
import { RequestStatus } from "@/types/requests";

import { selectHasMorePlaylists, selectPlaylist, selectPlaylistsStatus } from "./selectors";
import { loadPlaylists } from "./slice";

/**
 * A playlist of the library, if it is there. `usePlaylists` loads the first page of the library, and
 * this the next ones until the playlist is found. Without a playlist, `status` is a success only
 * once the whole library has loaded. `retry` loads the page that failed again.
 */
export const usePlaylist = (playlistId: string) => {
  const dispatch = useAppDispatch();
  const playlist = useAppSelector((state) => selectPlaylist(state, playlistId));
  const libraryStatus = useAppSelector(selectPlaylistsStatus);
  const hasMore = useAppSelector(selectHasMorePlaylists);
  const loadNextPage = useCallback(() => void dispatch(loadPlaylists()), [dispatch]);

  const mustContinue = !playlist && hasMore && libraryStatus === RequestStatus.SUCCESS;
  useEffect(() => {
    if (mustContinue) loadNextPage();
  }, [mustContinue, loadNextPage]);

  return {
    playlist,
    status: mustContinue ? RequestStatus.PENDING : libraryStatus,
    retry: loadNextPage
  };
};
