/** What features build their slices, sagas and hooks with. It depends on no feature. */
export { useAppDispatch, useAppSelector } from "./hooks";
export { type OptimisticUpdate, optimisticUpdate } from "./optimisticUpdate";
export {
  addPage,
  emptyList,
  hasMorePages,
  loadPage,
  type PageLoad,
  type PaginatedState,
  setPagePending
} from "./pagination";
export {
  getErrorMessage,
  idleRequest,
  type RequestState,
  setRequestError,
  setRequestPending,
  setRequestSuccess
} from "./requestState";
export { notifyError, notifySuccess } from "./toasts";
