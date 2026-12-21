import type { Action } from "@reduxjs/toolkit";
import type { SagaIterator } from "redux-saga";
import { call, put } from "redux-saga/effects";

import { getErrorMessage } from "./requestState";
import { notifyError, notifySuccess } from "./toasts";

export interface OptimisticUpdate<T> {
  /** Changes the state as if the request had already succeeded. */
  apply: Action;
  /** A promise, or a saga, e.g. to wait for something before the request is sent. */
  request: () => Promise<T> | SagaIterator<T>;
  /** Puts what the server returned in the state, e.g. the ID of a new playlist. */
  commit?: (result: T) => Action;
  /**
   * Undoes `apply`, and only that: restoring a copy of the state taken before would also undo the
   * changes made in the meantime.
   */
  rollback: Action;
  successMessage?: string;
  errorMessage: string;
}

/**
 * Shows the result of a mutation at once, and rolls it back with an error toast if it fails.
 * Run it from `takeEvery`: a cancelled saga would neither commit nor roll back.
 */
export function* optimisticUpdate<T>(update: OptimisticUpdate<T>): SagaIterator<void> {
  yield put(update.apply);
  let result: T;
  try {
    result = yield call(update.request);
  } catch (error) {
    yield put(update.rollback);
    yield notifyError(update.errorMessage, getErrorMessage(error));
    return;
  }
  if (update.commit) yield put(update.commit(result));
  if (update.successMessage) yield notifySuccess(update.successMessage);
}
