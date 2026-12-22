import type { Store } from "@reduxjs/toolkit";
import type { RouterHistory } from "@tanstack/react-router";
import type { SagaIterator, SagaMiddleware } from "redux-saga";
import { call, put, select, take, takeLeading } from "redux-saga/effects";

import {
  connectSession,
  createLoginRequest,
  exchangeCode,
  getCurrentUser,
  refreshToken,
  SpotifyError,
  type Token
} from "@/services/spotify";
import type { RootState } from "@/store/store";
import { getErrorMessage } from "@/store/toolkit";

import { accessTokenChanged, login, sessionFailed, sessionStarted, startSession } from "./slice";
import {
  clearToken,
  loadToken,
  saveLogin,
  saveToken,
  takeCodeVerifier,
  takeReturnUrl
} from "./storage";

const selectAccessToken = (state: RootState) => state.authentication.accessToken;

/** The only place that saves a token, so that Redux and the storage always hold the same one. */
function* saveTokenSaga(token: Token): SagaIterator<string> {
  yield call(saveToken, token);
  yield put(accessTokenChanged(token.accessToken));
  return token.accessToken;
}

/**
 * Replaces the access token in Redux with a valid one. Returns undefined if the user has to log in
 * again, and throws if the refresh failed for another reason, such as the network: the session may
 * still be valid then.
 */
function* renewTokenSaga(): SagaIterator<string | undefined> {
  const saved: Token | undefined = yield call(loadToken);
  if (!saved) return undefined;

  // Saved by a previous visit, or refreshed by another tab.
  if (saved.accessToken !== (yield select(selectAccessToken)) && saved.expiresAt > Date.now()) {
    return yield call(saveTokenSaga, saved);
  }
  try {
    return yield call(saveTokenSaga, yield call(refreshToken, saved.refreshToken));
  } catch (error) {
    if (!(error instanceof SpotifyError && error.code === "invalid_grant")) throw error;
    // Another tab may have used the refresh token first, and saved the new one.
    const latest: Token | undefined = yield call(loadToken);
    if (!latest || latest.refreshToken === saved.refreshToken) return undefined;
    return yield call(saveTokenSaga, latest);
  }
}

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

/**
 * Returns the authorization code Spotify has added to the URL, if any, and goes back to the page the
 * user wanted before the login. The code leaves the URL before it is used: it works only once.
 */
const takeAuthorizationCode = (history: RouterHistory) => {
  const url = new URL(history.location.href, window.location.origin);
  const code = url.searchParams.get("code");
  if (!code && !url.searchParams.has("error")) return null;

  const returnUrl = takeReturnUrl();
  // Not an answer to a login of this tab.
  if (!code && !returnUrl) return null;

  url.searchParams.delete("code");
  history.replace(returnUrl ?? url.pathname + url.search + url.hash);
  if (!code) throw new Error("Spotify refused the login. Reload the page to try again.");
  return code;
};

function* startSessionSaga(history: RouterHistory): SagaIterator<void> {
  try {
    const code: string | null = yield call(takeAuthorizationCode, history);
    if (code) {
      const codeVerifier: string | null = yield call(takeCodeVerifier);
      if (!codeVerifier) throw new Error("The login was not started from this browser");
      yield call(saveTokenSaga, yield call(exchangeCode, code, codeVerifier));
    } else if (!(yield call(renewTokenSaga))) {
      yield put(login());
      return;
    }
    yield put(sessionStarted(yield call(getCurrentUser)));
  } catch (error) {
    yield put(sessionFailed(getErrorMessage(error)));
  }
}

function* loginSaga(history: RouterHistory): SagaIterator<void> {
  try {
    yield call(clearToken);
    const { url, codeVerifier } = yield call(createLoginRequest);
    yield call(saveLogin, codeVerifier, history.location.href);
    yield call(() => window.location.assign(url));
  } catch (error) {
    yield put(sessionFailed(getErrorMessage(error)));
  }
}

export function* authSaga(history: RouterHistory): SagaIterator<void> {
  yield takeLeading(login.type, loginSaga, history);
  // Only once: React's strict mode runs effects twice, and a code can be exchanged only once.
  yield take(startSession.type);
  yield call(startSessionSaga, history);
}
