import type { SagaIterator } from "redux-saga";
import { call, takeLatest, takeLeading } from "redux-saga/effects";

import { searchTracks } from "@/services/spotify";
import { loadPage, type PageLoad } from "@/store/toolkit";
import type { Track } from "@/types/models";

import { loadMoreResults, resultsFailed, resultsLoaded, searchChanged } from "./slice";

/** Loads the pages of a search for as long as it is the current one. */
function* currentSearchSaga({
  payload: query
}: ReturnType<typeof searchChanged>): SagaIterator<void> {
  if (query === undefined) return;
  const load: PageLoad<Track> = {
    selectList: (state) => state.search,
    fetchPage: (cursor, signal) => searchTracks(query, cursor, signal),
    loaded: resultsLoaded,
    failed: resultsFailed,
    errorMessage: "Could not load the results"
  };
  yield call(loadPage<Track>, load);
  yield takeLeading(loadMoreResults.type, loadPage<Track>, load);
}

export default function* searchSaga(): SagaIterator<void> {
  yield takeLatest(searchChanged.type, currentSearchSaga);
}
