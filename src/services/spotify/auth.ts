import axios from "axios";

import { toSpotifyError } from "./errors";
import { base64encode, generateRandomString, sha256 } from "./pkce";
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

/** The Spotify login page, and the verifier `exchangeCode` needs when the user comes back. */
export async function createLoginRequest(): Promise<{ url: string; codeVerifier: string }> {
  const clientId = getClientId();
  const codeVerifier = generateRandomString(64);
  const url = new URL("https://accounts.spotify.com/authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: SCOPES.join(" "),
    code_challenge_method: "S256",
    code_challenge: base64encode(await sha256(codeVerifier)),
    redirect_uri: REDIRECT_URI
  }).toString();
  return { url: url.toString(), codeVerifier };
}

async function requestToken(params: Record<string, string>): Promise<TokenResponse> {
  const body = new URLSearchParams({ client_id: getClientId(), ...params });
  try {
    const { data } = await axios.post<TokenResponse>(
      "https://accounts.spotify.com/api/token",
      body
    );
    return data;
  } catch (error) {
    throw toSpotifyError(error);
  }
}

const toToken = (response: TokenResponse, previousRefreshToken = ""): Token => ({
  accessToken: response.access_token,
  refreshToken: response.refresh_token ?? previousRefreshToken,
  expiresAt: Date.now() + response.expires_in * 1000
});

export const exchangeCode = async (code: string, codeVerifier: string): Promise<Token> =>
  toToken(
    await requestToken({
      grant_type: "authorization_code",
      code,
      code_verifier: codeVerifier,
      redirect_uri: REDIRECT_URI
    })
  );

export const refreshToken = async (currentRefreshToken: string): Promise<Token> =>
  toToken(
    await requestToken({ grant_type: "refresh_token", refresh_token: currentRefreshToken }),
    currentRefreshToken
  );
