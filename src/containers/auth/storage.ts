import type { Token } from "@/services/spotify";

export const saveToken = ({ accessToken, refreshToken, expiresAt }: Token) => {
  localStorage.setItem("access_token", accessToken);
  localStorage.setItem("refresh_token", refreshToken);
  // In seconds since the epoch.
  localStorage.setItem("expires_at", String(expiresAt / 1000));
};

export const loadToken = (): Token | undefined => {
  const accessToken = localStorage.getItem("access_token");
  const refreshToken = localStorage.getItem("refresh_token");
  if (!accessToken || !refreshToken) return undefined;
  // Without a valid date, the token counts as expired.
  const expiresAt = Number(localStorage.getItem("expires_at")) * 1000 || 0;
  return { accessToken, refreshToken, expiresAt };
};

export const clearToken = () =>
  ["access_token", "refresh_token", "expires_at"].forEach((key) => localStorage.removeItem(key));

const take = (storage: Storage, key: string) => {
  const value = storage.getItem(key);
  storage.removeItem(key);
  return value;
};

/** Remembers, during a login, its verifier and the page the user wanted. */
export const saveLogin = (codeVerifier: string, returnUrl: string) => {
  localStorage.setItem("code_verifier", codeVerifier);
  // Each tab has its own.
  sessionStorage.setItem("return_url", returnUrl);
};

/** The verifier can be used only once. */
export const takeCodeVerifier = () => take(localStorage, "code_verifier");

/** Returns null if this tab has not started a login. */
export const takeReturnUrl = () => take(sessionStorage, "return_url");
