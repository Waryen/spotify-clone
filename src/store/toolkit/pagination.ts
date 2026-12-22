import type { Action } from "@reduxjs/toolkit";
import type { SagaIterator } from "redux-saga";
import { call, cancelled, put, select } from "redux-saga/effects";

import type { ListPage, RequestStatus } from "@/types/requests";

import type { RootState } from "../store";
import { notifyError } from "./toasts";

/** A list that is loaded page by page. Its status is the one of the last page asked for. */
export interface PaginatedList<T> extends ListPage<T> {
  status: RequestStatus;
}

export const emptyList: PaginatedList<never> = { items: [], status: "idle" };

export const hasMorePages = ({ nextCursor }: ListPage<unknown>) => nextCursor !== undefined;

// These change an Immer draft, so call them from reducers.

/** Asks for the next page, or the one that failed. Does nothing once the list is complete. */
export const requestPage = (list: PaginatedList<unknown>) => {
  if (list.status !== "success" || hasMorePages(list)) list.status = "pending";
};

/** Adds a page. One that holds no item has nothing to show, so the next one is needed at once. */
export const addPage = <T>(list: PaginatedList<T>, { items, nextCursor }: ListPage<T>) => {
  list.items.push(...items);
  list.nextCursor = nextCursor;
  if (items.length > 0 || nextCursor === undefined) list.status = "success";
};

export interface PageLoad<T> {
  selectList: (state: RootState) => PaginatedList<T>;
  fetchPage: (cursor: number, signal: AbortSignal) => Promise<ListPage<T>>;
  /** Its reducer calls `addPage`. */
  loaded: (page: ListPage<T>) => Action;
  /** Its reducer sets the status of the list. */
  failed: () => Action;
  errorMessage: string;
  /** Runs before each request, e.g. to wait for what the page depends on. */
  beforeFetch?: () => SagaIterator<void>;
}

/**
 * Loads the page that `requestPage` has asked for, and goes on for as long as the list is pending.
 * Run it from `takeLeading`, so that a page is never asked for twice. Cancelling it aborts the
 * request.
 */
export function* loadPage<T>(load: PageLoad<T>): SagaIterator<void> {
  const controller = new AbortController();
  try {
    while ((yield select(load.selectList)).status === "pending") {
      if (load.beforeFetch) yield call(load.beforeFetch);
      const { nextCursor = 0 }: PaginatedList<T> = yield select(load.selectList);
      yield put(load.loaded(yield call(load.fetchPage, nextCursor, controller.signal)));
    }
  } catch (error) {
    yield put(load.failed());
    yield notifyError(load.errorMessage, error);
  } finally {
    if (yield cancelled()) controller.abort();
  }
}
