import { useCallback, useEffect } from "react";

import { useAppDispatch, useAppSelector } from "@/store/toolkit";

import { selectSearchResults } from "./selectors";
import { closeSearch, loadMoreResults, searchForTracks } from "./slice";

/**
 * The tracks that match a query. The first page loads at once, and `loadMore` loads the next one,
 * or the one that failed.
 */
export const useSearch = (query: string) => {
  const dispatch = useAppDispatch();
  const results = useAppSelector((state) => selectSearchResults(state, query));
  const loadMore = useCallback(() => void dispatch(loadMoreResults()), [dispatch]);

  useEffect(() => {
    dispatch(searchForTracks(query));
    return () => void dispatch(closeSearch());
  }, [dispatch, query]);

  return { ...results, loadMore };
};
