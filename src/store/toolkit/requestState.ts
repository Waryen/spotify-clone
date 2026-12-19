import { RequestStatus } from "@/types/requests";

/** The part of a slice's state that follows a request. */
export interface RequestState {
  status: RequestStatus;
  error?: string;
}

export const idleRequest: RequestState = { status: RequestStatus.IDLE };

// These change an Immer draft, so call them from reducers.

export const setRequestPending = (state: RequestState) => {
  state.status = RequestStatus.PENDING;
  delete state.error;
};

export const setRequestSuccess = (state: RequestState) => {
  state.status = RequestStatus.SUCCESS;
  delete state.error;
};

export const setRequestError = (state: RequestState, message: string) => {
  state.status = RequestStatus.ERROR;
  state.error = message;
};

export const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
