import type { RouterHistory } from "@tanstack/react-router";
import type { SagaIterator } from "redux-saga";
import { call, put, select, take, takeLeading } from "redux-saga/effects";

import {
  createLoginRequest,
  exchangeCode,
  getCurrentUser,
  refreshToken,
  SessionExpiredError,
  SpotifyError,
  type Token
} from "@/services/spotify";
import { getErrorMessage } from "@/store/toolkit";
import type { User } from "@/types/models";

import { redirectTo } from "./redirect";
import { selectAccessToken } from "./selectors";
import { accessTokenChanged, login, sessionFailed, sessionStarted, startSession } from "./slice";
import {
  clearToken,
  loadToken,
  saveCodeVerifier,
  saveReturnUrl,
  saveToken,
  takeCodeVerifier,
  takeReturnUrl
} from "./storage";

/** The only place that sets a token, so that Redux and the storage always hold the same one. */
function* setToken(token: Token): SagaIterator<void> {
  yield call(saveToken, token);
  yield put(accessTokenChanged(token.accessToken));
}

/**
 * Replaces the access token in Redux with a valid one. Returns undefined if the user has to log in
 * again, and throws if the refresh failed for another reason, such as the network: the session may
 * still be valid then.
 */
export function* renewTokenSaga(): SagaIterator<string | undefined> {
  const currentToken: string | undefined = yield select(selectAccessToken);
  const savedToken: Token | undefined = yield call(loadToken);
  if (!savedToken) return undefined;

  // Saved by a previous visit, or refreshed by another tab.
  if (savedToken.accessToken !== currentToken && savedToken.expiresAt > Date.now()) {
    yield put(accessTokenChanged(savedToken.accessToken));
    return savedToken.accessToken;
  }

  try {
    const token: Token = yield call(refreshToken, savedToken.refreshToken);
    yield call(setToken, token);
    return token.accessToken;
  } catch (error) {
    if (!(error instanceof SpotifyError && error.code === "invalid_grant")) throw error;

    // Another tab may have used the refresh token first, and saved the new one.
    const latestToken: Token | undefined = yield call(loadToken);
    if (!latestToken || latestToken.refreshToken === savedToken.refreshToken) return undefined;
    yield put(accessTokenChanged(latestToken.accessToken));
    return latestToken.accessToken;
  }
}

/**
 * Returns the authorization code Spotify has added to the URL, if any, and goes back to the page the
 * user wanted before the login. The code leaves the URL before it is used: it works only once.
 */
function takeAuthorizationCode(history: RouterHistory) {
  const url = new URL(history.location.href, window.location.origin);
  const code = url.searchParams.get("code");
  const isRefused = url.searchParams.has("error");
  if (!code && !isRefused) return null;

  const returnUrl = takeReturnUrl();
  // Not an answer to a login of this tab.
  if (!code && !returnUrl) return null;

  url.searchParams.delete("code");
  history.replace(returnUrl ?? url.pathname + url.search + url.hash);
  if (!code) throw new Error("Spotify refused the login. Reload the page to try again.");
  return code;
}

function* exchangeCodeSaga(code: string): SagaIterator<void> {
  const codeVerifier: string | null = yield call(takeCodeVerifier);
  if (!codeVerifier) throw new Error("The login was not started from this browser");
  const token: Token = yield call(exchangeCode, code, codeVerifier);
  yield call(setToken, token);
}

function* startSessionSaga(history: RouterHistory): SagaIterator<void> {
  try {
    const code: string | null = yield call(takeAuthorizationCode, history);
    if (code) {
      yield call(exchangeCodeSaga, code);
    } else if (!(yield call(renewTokenSaga))) {
      yield put(login());
      return;
    }
    const user: User = yield call(getCurrentUser);
    yield put(sessionStarted(user));
  } catch (error) {
    // The client has already started a new login.
    if (error instanceof SessionExpiredError) return;
    yield put(sessionFailed(getErrorMessage(error)));
  }
}

function* loginSaga(history: RouterHistory): SagaIterator<void> {
  try {
    yield call(clearToken);
    const { url, codeVerifier }: { url: string; codeVerifier: string } =
      yield call(createLoginRequest);
    yield call(saveCodeVerifier, codeVerifier);
    yield call(saveReturnUrl, history.location.href);
    yield call(redirectTo, url);
  } catch (error) {
    yield put(sessionFailed(getErrorMessage(error)));
  }
}

export default function* authSaga(history: RouterHistory): SagaIterator<void> {
  yield takeLeading(login.type, loginSaga, history);
  // Only once: React's strict mode runs effects twice, and a code can be exchanged only once.
  yield take(startSession.type);
  yield call(startSessionSaga, history);
}
