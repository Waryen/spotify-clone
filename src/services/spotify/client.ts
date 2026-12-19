import axios, { AxiosRequestConfig } from "axios";

import { SessionExpiredError, SpotifyError, toSpotifyError } from "./errors";

/** The session of the logged-in user, which the authentication feature owns. */
export interface Session {
  getAccessToken: () => string | undefined;
  /** Resolves to the new token, or to undefined if the user has to log in again. */
  renewAccessToken: () => Promise<string | undefined>;
  /** Called when Spotify no longer accepts the session. */
  end: () => void;
}

export const client = axios.create({ baseURL: "https://api.spotify.com/v1" });

let session: Session | undefined;
let renewal: Promise<string | undefined> | undefined;

export const connectSession = (newSession: Session) => {
  session = newSession;
  renewal = undefined;
};

async function send<T>(config: AxiosRequestConfig, token: string | undefined): Promise<T> {
  try {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const { data } = await client.request<T>({ ...config, headers });
    return data;
  } catch (error) {
    throw toSpotifyError(error);
  }
}

const isUnauthorized = (error: unknown) => error instanceof SpotifyError && error.status === 401;

/** Concurrent requests share one renewal, including those rejected after it has ended. */
function renewToken({ getAccessToken, renewAccessToken }: Session, rejected: string | undefined) {
  const current = getAccessToken();
  if (current && current !== rejected) return current;

  renewal ??= renewAccessToken().finally(() => {
    renewal = undefined;
  });
  return renewal;
}

/** Calls the Spotify API. A rejected token is renewed once and the request retried. */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  if (!session) throw new Error("connectSession must be called before any request");
  const currentSession = session;
  const token = currentSession.getAccessToken();

  try {
    return await send<T>(config, token);
  } catch (error) {
    if (!isUnauthorized(error)) throw error;
  }

  const newToken = await renewToken(currentSession, token);
  if (newToken) {
    try {
      return await send<T>(config, newToken);
    } catch (error) {
      if (!isUnauthorized(error)) throw error;
    }
  }

  currentSession.end();
  throw new SessionExpiredError();
}
