import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { addPage, emptyList, type PaginatedList, requestPage } from "@/store/toolkit";
import type { Track } from "@/types/models";
import type { ListPage } from "@/types/requests";

/** The results of the current search, the best ones first. */
interface SearchState extends PaginatedList<Track> {
  query?: string;
}

const searchSlice = createSlice({
  name: "search",
  initialState: emptyList as SearchState,
  reducers: {
    /** Replaces the current search and loads its first page. Without a query, only closes it. */
    searchChanged: (_, { payload: query }: PayloadAction<string | undefined>): SearchState =>
      query === undefined ? emptyList : { ...emptyList, query, status: "pending" },
    /** Loads the next page of the current search, or the one that failed. */
    loadMoreResults: requestPage,
    resultsLoaded: (state, { payload }: PayloadAction<ListPage<Track>>) => addPage(state, payload),
    resultsFailed: (state) => {
      state.status = "error";
    }
  }
});

export const { searchChanged, loadMoreResults, resultsLoaded, resultsFailed } = searchSlice.actions;

export default searchSlice.reducer;
