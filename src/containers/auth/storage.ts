import type { Token } from "@/services/spotify";

const ACCESS_TOKEN = "access_token";
const REFRESH_TOKEN = "refresh_token";
/** In seconds since the epoch. */
const EXPIRES_AT = "expires_at";
const CODE_VERIFIER = "code_verifier";

export const saveToken = ({ accessToken, refreshToken, expiresAt }: Token) => {
  localStorage.setItem(ACCESS_TOKEN, accessToken);
  localStorage.setItem(REFRESH_TOKEN, refreshToken);
  localStorage.setItem(EXPIRES_AT, String(expiresAt / 1000));
};

export const loadToken = (): Token | undefined => {
  const accessToken = localStorage.getItem(ACCESS_TOKEN);
  const refreshToken = localStorage.getItem(REFRESH_TOKEN);
  if (!accessToken || !refreshToken) return undefined;
  // Without a valid date, the token counts as expired.
  const expiresAt = Number(localStorage.getItem(EXPIRES_AT)) * 1000 || 0;
  return { accessToken, refreshToken, expiresAt };
};

export const clearToken = () => {
  [ACCESS_TOKEN, REFRESH_TOKEN, EXPIRES_AT].forEach((key) => localStorage.removeItem(key));
};

export const saveCodeVerifier = (codeVerifier: string) =>
  localStorage.setItem(CODE_VERIFIER, codeVerifier);

/** The verifier can be used only once. */
export const takeCodeVerifier = () => {
  const codeVerifier = localStorage.getItem(CODE_VERIFIER);
  localStorage.removeItem(CODE_VERIFIER);
  return codeVerifier;
};
