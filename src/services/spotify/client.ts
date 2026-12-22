import axios, { type AxiosRequestConfig } from "axios";

import { SpotifyError, toSpotifyError } from "./errors";

/** The session of the logged-in user, which the authentication feature owns. */
interface Session {
  getAccessToken: () => string | undefined;
  /** Resolves to the new token, or to undefined if the user has to log in again. */
  renewAccessToken: () => Promise<string | undefined>;
  /** Called when Spotify no longer accepts the session, to log the user in again. */
  end: () => void;
}

let session: Session;
let renewal: Promise<string | undefined> | undefined;

/** Must be called before any request. */
export const connectSession = (newSession: Session) => {
  session = newSession;
};

const client = axios.create({ baseURL: "https://api.spotify.com/v1" });

/** Returns undefined if Spotify rejects the token. */
const send = async <T>(config: AxiosRequestConfig, token: string | undefined) => {
  try {
    return await client.request<T>({ ...config, headers: { Authorization: `Bearer ${token}` } });
  } catch (cause) {
    const error = toSpotifyError(cause);
    if (error.status === 401) return undefined;
    throw error;
  }
};

/** Concurrent requests share one renewal, including those rejected after it has ended. */
const renewToken = (rejected: string | undefined) => {
  const current = session.getAccessToken();
  if (current && current !== rejected) return current;
  renewal ??= session.renewAccessToken().finally(() => (renewal = undefined));
  return renewal;
};

/** Calls the Spotify API. A rejected token is renewed once and the request retried. */
export const request = async <T>(config: AxiosRequestConfig): Promise<T> => {
  const token = session.getAccessToken();
  let response = await send<T>(config, token);
  if (!response) {
    const newToken = await renewToken(token);
    response = newToken ? await send<T>(config, newToken) : undefined;
  }
  if (response) return response.data;

  session.end();
  // The browser is leaving for the login page. Only a change that is lost is worth an error.
  if (config.method) throw new SpotifyError("Your session has expired", 401);
  return new Promise(() => {});
};
