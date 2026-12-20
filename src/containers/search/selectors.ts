import { createSelector } from "@reduxjs/toolkit";

import type { RootState } from "@/store/store";
import { hasMorePages } from "@/store/toolkit";
import type { Track } from "@/types/models";
import { RequestStatus } from "@/types/requests";

export const selectResultsList = (state: RootState) => state.search;

const NO_TRACKS: Track[] = [];

/** The results for a query. The state may still hold those of the previous one. */
export const selectSearchResults = createSelector(
  [selectResultsList, (_: RootState, query: string) => query],
  (list, query) =>
    list.query === query
      ? { tracks: list.items, status: list.status, hasMore: hasMorePages(list) }
      : { tracks: NO_TRACKS, status: RequestStatus.IDLE, hasMore: false }
);
