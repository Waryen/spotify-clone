import type { Store } from "@reduxjs/toolkit";
import type { SagaMiddleware } from "redux-saga";

import { connectSession } from "@/services/spotify";
import type { RootState } from "@/store/store";

import { renewTokenSaga } from "./authSagas";
import { selectAccessToken } from "./selectors";
import { login } from "./slice";

/** Gives the Spotify client the token of the store, and the means to renew it. */
export const connectAuth = (
  store: Pick<Store<RootState>, "getState" | "dispatch">,
  sagaMiddleware: SagaMiddleware
) =>
  connectSession({
    getAccessToken: () => selectAccessToken(store.getState()),
    renewAccessToken: () => sagaMiddleware.run(renewTokenSaga).toPromise(),
    end: () => store.dispatch(login())
  });
