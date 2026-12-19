import { act, renderHook } from "@testing-library/react";
import { ReactNode } from "react";
import { Provider } from "react-redux";

import { RequestStatus } from "@/types/requests";

import { setupStore } from "./store";
import { useAppDispatch, useAppSelector } from "./toolkit";

describe("setupStore", () => {
  it("starts from the preloaded state, which the typed hooks read", () => {
    const store = setupStore({
      authentication: { status: RequestStatus.SUCCESS, user: { id: "user-1", name: "Ada" } }
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );

    const { result } = renderHook(
      () => ({
        dispatch: useAppDispatch(),
        name: useAppSelector((state) => state.authentication.user?.name)
      }),
      { wrapper }
    );

    expect(result.current.name).toBe("Ada");
    act(() => void result.current.dispatch({ type: "unknown" }));
    expect(store.getState().authentication.status).toBe(RequestStatus.SUCCESS);
  });
});
