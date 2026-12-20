import { mockSpotify } from "@/testing/mockSpotify";

import { createLoginRequest, exchangeCode, refreshToken, SpotifyError } from ".";

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const NOW = 1_000_000;

const form = (body?: string) => Object.fromEntries(new URLSearchParams(body));

beforeEach(() => {
  vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "client-id");
  vi.spyOn(Date, "now").mockReturnValue(NOW);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("createLoginRequest", () => {
  it("builds the authorization URL, with space-separated scopes", async () => {
    const { url, codeVerifier } = await createLoginRequest();

    const { origin, pathname, searchParams } = new URL(url);
    expect(origin + pathname).toBe("https://accounts.spotify.com/authorize");
    expect(Object.fromEntries(searchParams)).toMatchObject({
      client_id: "client-id",
      response_type: "code",
      code_challenge_method: "S256",
      redirect_uri: window.location.origin
    });
    expect(searchParams.get("scope")?.split(" ")).toEqual(
      expect.arrayContaining([
        "playlist-read-private",
        "playlist-read-collaborative",
        "playlist-modify-private"
      ])
    );
    expect(searchParams.get("scope")).not.toContain(",");
    expect(searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    expect(codeVerifier).toMatch(/^\w{64}$/);
  });

  it("explains how to fix a missing client ID", async () => {
    vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "");

    await expect(createLoginRequest()).rejects.toThrow("VITE_SPOTIFY_CLIENT_ID");
  });
});

describe("exchangeCode", () => {
  it("exchanges the authorization code for a token", async () => {
    const requests = mockSpotify(() => ({
      data: { access_token: "access", refresh_token: "refresh", expires_in: 3600 }
    }));

    await expect(exchangeCode("code", "verifier")).resolves.toEqual({
      accessToken: "access",
      refreshToken: "refresh",
      expiresAt: NOW + 3_600_000
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ method: "POST", url: TOKEN_URL, token: undefined });
    expect(form(requests[0].body)).toEqual({
      client_id: "client-id",
      grant_type: "authorization_code",
      code: "code",
      code_verifier: "verifier",
      redirect_uri: window.location.origin
    });
  });

  it("reports the error Spotify returns", async () => {
    mockSpotify(() => ({
      status: 400,
      data: { error: "invalid_grant", error_description: "Authorization code expired" }
    }));

    const error = await exchangeCode("code", "verifier").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SpotifyError);
    expect(error).toMatchObject({
      message: "Authorization code expired",
      code: "invalid_grant",
      status: 400
    });
  });
});

describe("refreshToken", () => {
  it("returns the new token", async () => {
    const requests = mockSpotify(() => ({
      data: { access_token: "access", refresh_token: "rotated", expires_in: 3600 }
    }));

    await expect(refreshToken("refresh")).resolves.toMatchObject({
      accessToken: "access",
      refreshToken: "rotated"
    });
    expect(form(requests[0].body)).toEqual({
      client_id: "client-id",
      grant_type: "refresh_token",
      refresh_token: "refresh"
    });
  });

  it("keeps the refresh token when Spotify does not send a new one", async () => {
    mockSpotify(() => ({ data: { access_token: "access", expires_in: 3600 } }));

    await expect(refreshToken("refresh")).resolves.toMatchObject({ refreshToken: "refresh" });
  });
});
