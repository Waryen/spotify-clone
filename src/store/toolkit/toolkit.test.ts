import { configureStore, createSlice, PayloadAction } from "@reduxjs/toolkit";
import createSagaMiddleware from "redux-saga";
import { toast } from "sonner";

import { RequestStatus } from "@/types/requests";

import {
  idleRequest,
  optimisticUpdate,
  RequestState,
  setRequestError,
  setRequestPending,
  setRequestSuccess
} from ".";

describe("request status", () => {
  it("follows a request, and forgets the error of the previous one", () => {
    const state: RequestState = { ...idleRequest };
    expect(state).toEqual({ status: RequestStatus.IDLE });

    setRequestPending(state);
    expect(state).toEqual({ status: RequestStatus.PENDING });

    setRequestError(state, "Offline");
    expect(state).toEqual({ status: RequestStatus.ERROR, error: "Offline" });

    setRequestPending(state);
    expect(state).toEqual({ status: RequestStatus.PENDING });

    setRequestSuccess(state);
    expect(state).toEqual({ status: RequestStatus.SUCCESS });
  });
});

describe("optimisticUpdate", () => {
  const { actions, reducer } = createSlice({
    name: "names",
    initialState: ["a"],
    reducers: {
      added: (state, { payload }: PayloadAction<string>) => void state.push(payload),
      removed: (state, { payload }: PayloadAction<string>) => state.filter((n) => n !== payload),
      renamed: (state, { payload }: PayloadAction<{ from: string; to: string }>) =>
        state.map((n) => (n === payload.from ? payload.to : n))
    }
  });

  const setup = () => {
    const saga = createSagaMiddleware();
    const store = configureStore({ reducer, middleware: () => [saga] as never });
    const add = (name: string, request: () => Promise<string>) =>
      saga
        .run(optimisticUpdate<string>, {
          apply: actions.added(name),
          request,
          commit: (saved) => actions.renamed({ from: name, to: saved }),
          rollback: actions.removed(name),
          successMessage: "Name added",
          errorMessage: "Could not add the name"
        })
        .toPromise();
    return { store, add };
  };

  beforeEach(() => {
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("applies the change before the request ends, then commits the result", async () => {
    const { store, add } = setup();
    const { promise, resolve } = Promise.withResolvers<string>();

    const done = add("temporary", () => promise);
    expect(store.getState()).toEqual(["a", "temporary"]);
    expect(toast.success).not.toHaveBeenCalled();

    resolve("saved");
    await done;
    expect(store.getState()).toEqual(["a", "saved"]);
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Name added");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("rolls back only its own change when the request fails", async () => {
    const { store, add } = setup();
    const { promise, reject } = Promise.withResolvers<string>();

    const failing = add("b", () => promise);
    await add("c", async () => "c");
    reject(new Error("Offline"));
    await failing;

    expect(store.getState()).toEqual(["a", "c"]);
    expect(toast.error).toHaveBeenCalledExactlyOnceWith("Could not add the name", {
      description: "Offline"
    });
  });
});
