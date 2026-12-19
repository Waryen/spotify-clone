/**
 * See **Code Verifier** section in https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
 */
export const generateRandomString = (length: number) => {
  const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const values = crypto.getRandomValues(new Uint8Array(length));
  return values.reduce((acc, x) => acc + possible[x % possible.length], "");
};

/**
 * See **Code Challenge** section in https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
 */
export const sha256 = async (plain: string) => {
  const encoder = new TextEncoder();
  const data = encoder.encode(plain);
  return window.crypto.subtle.digest("SHA-256", data);
};

/**
 * See **Code Challenge** section in https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
 */
export const base64encode = (input: ArrayBufferLike) => {
  return btoa(String.fromCharCode(...new Uint8Array(input)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
};
