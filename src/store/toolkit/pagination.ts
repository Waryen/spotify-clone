import type { Action } from "@reduxjs/toolkit";
import type { SagaIterator } from "redux-saga";
import { call, cancelled, put, select } from "redux-saga/effects";

import type { ListPage } from "@/types/pagination";
import { RequestStatus } from "@/types/requests";

import type { RootState } from "../store";
import {
  idleRequest,
  type RequestState,
  setRequestPending,
  setRequestSuccess
} from "./requestState";

/** A list that is loaded page by page. Its status is the one of the last page asked for. */
export interface PaginatedState<T> extends RequestState, ListPage<T> {}

/** Nothing is loaded yet. */
export const emptyList: PaginatedState<never> = { ...idleRequest, items: [] };

export const hasMorePages = ({ nextCursor }: PaginatedState<unknown>) => nextCursor !== undefined;

// These change an Immer draft, so call them from reducers.

/** Asks for the next page, or the one that failed. Does nothing once the list is complete. */
export const setPagePending = (state: PaginatedState<unknown>) => {
  const isComplete = state.status === RequestStatus.SUCCESS && !hasMorePages(state);
  if (!isComplete) setRequestPending(state);
};

/** Adds a page. One that holds no item has nothing to show, so the next one is needed at once. */
export const addPage = <T>(state: PaginatedState<T>, { items, nextCursor }: ListPage<T>) => {
  state.items.push(...items);
  state.nextCursor = nextCursor;
  if (items.length > 0 || nextCursor === undefined) setRequestSuccess(state);
};

/** `P` is the page as `fetchPage` returns it, which may tell more than its items. */
export interface PageLoad<T, P extends ListPage<T> = ListPage<T>> {
  selectList: (state: RootState) => PaginatedState<T>;
  /** The cursor is undefined for the first page. */
  fetchPage: (cursor: number | undefined, signal: AbortSignal) => Promise<P>;
  /** Its reducer calls `addPage`. */
  loaded: (page: P) => Action;
  onError: (error: unknown) => SagaIterator<void>;
  /** Runs before each request, e.g. to wait for what the page depends on, or to say it is sent. */
  beforeFetch?: () => SagaIterator<void>;
}

/**
 * Loads the page that `setPagePending` has asked for. Run it from `takeLeading`, so that a page is
 * never asked for twice. Cancelling it aborts the request.
 */
export function* loadPage<T, P extends ListPage<T> = ListPage<T>>(
  load: PageLoad<T, P>
): SagaIterator<void> {
  const controller = new AbortController();
  try {
    for (;;) {
      const { status }: PaginatedState<T> = yield select(load.selectList);
      if (status !== RequestStatus.PENDING) return;
      if (load.beforeFetch) yield call(load.beforeFetch);
      // It may have changed while `beforeFetch` waited.
      const { nextCursor }: PaginatedState<T> = yield select(load.selectList);
      const page: P = yield call(load.fetchPage, nextCursor, controller.signal);
      yield put(load.loaded(page));
    }
  } catch (error) {
    yield call(load.onError, error);
  } finally {
    if (yield cancelled()) controller.abort();
  }
}
