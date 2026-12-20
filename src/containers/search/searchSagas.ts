import type { SagaIterator } from "redux-saga";
import { call, put, takeLatest, takeLeading } from "redux-saga/effects";

import { searchTracks, SessionExpiredError } from "@/services/spotify";
import { getErrorMessage, loadPage, notifyError } from "@/store/toolkit";
import type { Track } from "@/types/models";

import { selectResultsList } from "./selectors";
import {
  closeSearch,
  loadMoreResults,
  resultsFailed,
  resultsLoaded,
  searchForTracks
} from "./slice";

function* resultsErrorSaga(error: unknown): SagaIterator<void> {
  // The client has already started a new login.
  if (error instanceof SessionExpiredError) return;
  const message = getErrorMessage(error);
  yield put(resultsFailed(message));
  yield notifyError("Could not load the results", message);
}

function* loadResultsPageSaga(query: string): SagaIterator<void> {
  yield call(loadPage<Track>, {
    selectList: selectResultsList,
    fetchPage: (cursor, signal) => searchTracks(query, cursor, signal),
    loaded: resultsLoaded,
    onError: resultsErrorSaga
  });
}

/** Loads the pages of a search for as long as it is the current one. */
function* currentSearchSaga(
  action: ReturnType<typeof searchForTracks | typeof closeSearch>
): SagaIterator<void> {
  // Closing a search only cancels its load.
  if (!searchForTracks.match(action)) return;
  yield call(loadResultsPageSaga, action.payload);
  yield takeLeading(loadMoreResults.type, loadResultsPageSaga, action.payload);
}

export default function* searchSaga(): SagaIterator<void> {
  // Only the last search matters.
  yield takeLatest([searchForTracks.type, closeSearch.type], currentSearchSaga);
}
