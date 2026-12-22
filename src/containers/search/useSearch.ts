import { useCallback, useEffect } from "react";

import { emptyList, hasMorePages, useAppDispatch, useAppSelector } from "@/store/toolkit";

import { loadMoreResults, searchChanged } from "./slice";

/**
 * The tracks that match a query. The first page loads at once, and `loadMore` loads the next one,
 * or the one that failed.
 */
export const useSearch = (query: string) => {
  const dispatch = useAppDispatch();
  // The state may still hold the results of the previous query.
  const list = useAppSelector(({ search }) => (search.query === query ? search : emptyList));
  const loadMore = useCallback(() => void dispatch(loadMoreResults()), [dispatch]);

  useEffect(() => {
    dispatch(searchChanged(query));
    return () => void dispatch(searchChanged(undefined));
  }, [dispatch, query]);

  return { tracks: list.items, status: list.status, hasMore: hasMorePages(list), loadMore };
};
