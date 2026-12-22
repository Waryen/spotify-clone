import axios from "axios";

import { toSpotifyError } from "./errors";
import type { TokenResponse } from "./responses";

const SCOPES = [
  "user-read-email",
  "user-read-private",
  "playlist-read-private",
  "playlist-modify-private",
  "playlist-modify-public",
  "playlist-read-collaborative",
  "user-library-read"
];

const REDIRECT_URI = window.location.origin;

export interface Token {
  accessToken: string;
  refreshToken: string;
  /** In milliseconds since the epoch. */
  expiresAt: number;
}

const getClientId = () => {
  const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
  if (!clientId) {
    throw new Error(
      "The Spotify client ID is missing. Set VITE_SPOTIFY_CLIENT_ID in .env.local, as the README explains."
    );
  }
  return clientId;
};

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

/**
 * The Spotify login page, and the verifier `exchangeCode` needs when the user comes back.
 * See https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
 */
export const createLoginRequest = async () => {
  const codeVerifier = toBase64Url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
  const params = new URLSearchParams({
    response_type: "code",
    client_id: getClientId(),
    scope: SCOPES.join(" "),
    code_challenge_method: "S256",
    code_challenge: toBase64Url(new Uint8Array(challenge)),
    redirect_uri: REDIRECT_URI
  });
  return { url: `https://accounts.spotify.com/authorize?${params}`, codeVerifier };
};

const requestToken = async (params: Record<string, string>): Promise<Token> => {
  const body = new URLSearchParams({ client_id: getClientId(), ...params });
  try {
    const { data } = await axios.post<TokenResponse>(
      "https://accounts.spotify.com/api/token",
      body
    );
    return {
      accessToken: data.access_token,
      // A refresh does not always return a new one.
      refreshToken: data.refresh_token ?? params.refresh_token,
      expiresAt: Date.now() + data.expires_in * 1000
    };
  } catch (error) {
    throw toSpotifyError(error);
  }
};

export const exchangeCode = (code: string, codeVerifier: string) =>
  requestToken({
    grant_type: "authorization_code",
    code,
    code_verifier: codeVerifier,
    redirect_uri: REDIRECT_URI
  });

export const refreshToken = (currentRefreshToken: string) =>
  requestToken({ grant_type: "refresh_token", refresh_token: currentRefreshToken });
