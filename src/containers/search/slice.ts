import { createSlice, PayloadAction } from "@reduxjs/toolkit";

import {
  addPage,
  emptyList,
  type PaginatedState,
  setPagePending,
  setRequestError
} from "@/store/toolkit";
import type { Track } from "@/types/models";
import type { ListPage } from "@/types/pagination";

/** The results of the current search, the best ones first. */
export interface SearchState extends PaginatedState<Track> {
  query?: string;
}

const initialState: SearchState = emptyList;

const searchSlice = createSlice({
  name: "search",
  initialState,
  reducers: {
    /** Starts a search, in place of the current one, and loads its first page. */
    searchForTracks: (_, action: PayloadAction<string>) => {
      const state: SearchState = { ...initialState, query: action.payload };
      setPagePending(state);
      return state;
    },
    /** Loads the next page of the current search, or the one that failed. */
    loadMoreResults: (state) => {
      setPagePending(state);
    },
    closeSearch: () => initialState,
    resultsLoaded: (state, action: PayloadAction<ListPage<Track>>) => {
      addPage(state, action.payload);
    },
    resultsFailed: (state, action: PayloadAction<string>) => {
      setRequestError(state, action.payload);
    }
  }
});

export const { searchForTracks, loadMoreResults, closeSearch, resultsLoaded, resultsFailed } =
  searchSlice.actions;

export default searchSlice.reducer;
