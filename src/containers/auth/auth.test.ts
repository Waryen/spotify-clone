import { END } from "redux-saga";

import { getCurrentUser } from "@/services/spotify";
import { MockRequest, mockSpotify } from "@/services/spotify/testUtils";
import { AppStore, setupStore } from "@/store/store";
import { RequestStatus } from "@/types/requests";

import { redirectTo } from "./redirect";
import { startSession } from "./slice";

// jsdom cannot navigate.
vi.mock("./redirect", () => ({ redirectTo: vi.fn() }));

const USER = { id: "user-1", display_name: "Ada" };
const TOKEN = { access_token: "new", refresh_token: "new-refresh", expires_in: 3600 };
const unauthorized = { status: 401, data: { error: { status: 401, message: "Expired" } } };
const refused = { status: 400, data: { error: "invalid_grant", error_description: "Revoked" } };

let store: AppStore;

const authState = () => store.getState().authentication;
const isTokenRequest = ({ url }: MockRequest) => url === "https://accounts.spotify.com/api/token";
const redirected = () => vi.waitFor(() => expect(redirectTo).toHaveBeenCalled());
const settled = (status: RequestStatus) =>
  vi.waitFor(() => expect(authState().status).toBe(status));

const saveToken = (accessToken: string, secondsLeft: number) => {
  localStorage.setItem("access_token", accessToken);
  localStorage.setItem("refresh_token", "refresh");
  localStorage.setItem("expires_at", String(Date.now() / 1000 + secondsLeft));
};

const currentUrl = () => window.location.href.slice(window.location.origin.length);

/** Redux and the storage must never hold different tokens. */
const expectToken = (token?: string) => {
  expect(authState().accessToken).toBe(token);
  expect(localStorage.getItem("access_token")).toBe(token ?? null);
};

beforeEach(() => {
  vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "client-id");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(redirectTo).mockClear();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, "", "/");
  store = setupStore();
});

afterEach(() => {
  store.dispatch(END);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("starting without a session", () => {
  it("sends the user to the Spotify login", async () => {
    store.dispatch(startSession());
    await redirected();

    expect(redirectTo).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^https:\/\/accounts\.spotify\.com\/authorize\?/)
    );
    expect(localStorage.getItem("code_verifier")).toMatch(/^\w{64}$/);
  });

  it("reports a missing client ID", async () => {
    vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "");

    store.dispatch(startSession());
    await settled(RequestStatus.ERROR);

    expect(authState().error).toContain("VITE_SPOTIFY_CLIENT_ID");
    expect(redirectTo).not.toHaveBeenCalled();
  });
});

describe("coming back from the Spotify login", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/?code=code&q=ada");
    localStorage.setItem("code_verifier", "verifier");
  });

  it("exchanges the code once, saves the token and loads the user", async () => {
    const requests = mockSpotify((request) => ({ data: isTokenRequest(request) ? TOKEN : USER }));

    // React's strict mode runs effects twice.
    store.dispatch(startSession());
    store.dispatch(startSession());
    await settled(RequestStatus.SUCCESS);

    expect(requests.filter(isTokenRequest)).toHaveLength(1);
    expect(Object.fromEntries(new URLSearchParams(requests[0].body))).toMatchObject({
      code: "code",
      code_verifier: "verifier"
    });
    expect(requests[1].token).toBe("new");
    expectToken("new");
    expect(localStorage.getItem("refresh_token")).toBe("new-refresh");
    expect(localStorage.getItem("code_verifier")).toBeNull();
    expect(authState().user).toEqual({ id: "user-1", name: "Ada" });
    expect(window.location.search).toBe("?q=ada");
  });

  it("reports the error Spotify returns, and removes the used code from the URL", async () => {
    mockSpotify(() => refused);

    store.dispatch(startSession());
    await settled(RequestStatus.ERROR);

    expect(authState().error).toBe("Revoked");
    expect(window.location.search).toBe("?q=ada");
  });

  it("returns to the page the user wanted, once", async () => {
    window.history.replaceState({}, "", "/playlists/p1?sort=title#top");
    store.dispatch(startSession());
    await redirected();
    store.dispatch(END);

    window.history.replaceState({}, "", "/?code=code");
    mockSpotify((request) => ({ data: isTokenRequest(request) ? TOKEN : USER }));
    store = setupStore();
    store.dispatch(startSession());
    await settled(RequestStatus.SUCCESS);

    expect(currentUrl()).toBe("/playlists/p1?sort=title#top");
    expect(sessionStorage).toHaveLength(0);
  });

  it("leaves no stray question mark in the URL", async () => {
    window.history.replaceState({}, "", "/?code=code");
    mockSpotify((request) => ({ data: isTokenRequest(request) ? TOKEN : USER }));

    store.dispatch(startSession());
    await settled(RequestStatus.SUCCESS);

    expect(window.location.href).toBe(`${window.location.origin}/`);
  });

  it("reports a refused login, and keeps the page the user wanted for the next one", async () => {
    window.history.replaceState({}, "", "/playlists/p1");
    store.dispatch(startSession());
    await redirected();
    store.dispatch(END);

    window.history.replaceState({}, "", "/?error=access_denied");
    store = setupStore();
    store.dispatch(startSession());
    await settled(RequestStatus.ERROR);

    expect(authState().error).toMatch(/refused/);
    expect(currentUrl()).toBe("/playlists/p1");
  });

  it("fails without a code verifier", async () => {
    localStorage.removeItem("code_verifier");
    const requests = mockSpotify(() => ({}));

    store.dispatch(startSession());
    await settled(RequestStatus.ERROR);

    expect(requests).toHaveLength(0);
  });
});

describe("starting with a saved token", () => {
  it("reuses a token that is still valid", async () => {
    saveToken("saved", 3600);
    const requests = mockSpotify(() => ({ data: USER }));

    store.dispatch(startSession());
    await settled(RequestStatus.SUCCESS);

    expect(requests.map(({ token }) => token)).toEqual(["saved"]);
    expectToken("saved");
  });

  it("refreshes an expired token before using it", async () => {
    saveToken("saved", -1);
    const requests = mockSpotify((request) => ({ data: isTokenRequest(request) ? TOKEN : USER }));

    store.dispatch(startSession());
    await settled(RequestStatus.SUCCESS);

    expect(requests.map(isTokenRequest)).toEqual([true, false]);
    expect(requests[1].token).toBe("new");
    expectToken("new");
  });

  it("logs in again when the expired token cannot be refreshed", async () => {
    saveToken("saved", -1);
    mockSpotify(() => refused);

    store.dispatch(startSession());
    await redirected();

    expectToken(undefined);
    expect(authState().status).toBe(RequestStatus.PENDING);
  });

  it("logs in again, without an error, when Spotify keeps rejecting the token", async () => {
    saveToken("saved", 3600);
    mockSpotify((request) => (isTokenRequest(request) ? { data: TOKEN } : unauthorized));

    store.dispatch(startSession());
    await redirected();

    expectToken(undefined);
    expect(authState().status).toBe(RequestStatus.PENDING);
  });

  it("keeps the session when Spotify cannot be reached", async () => {
    saveToken("saved", -1);
    mockSpotify(() => ({ status: 503 }));

    store.dispatch(startSession());
    await settled(RequestStatus.ERROR);

    expect(localStorage.getItem("refresh_token")).toBe("refresh");
    expect(redirectTo).not.toHaveBeenCalled();
  });

  it("reports an error when the user cannot be loaded", async () => {
    saveToken("saved", 3600);
    mockSpotify(() => ({ status: 500, data: { error: { status: 500, message: "Oops" } } }));

    store.dispatch(startSession());
    await settled(RequestStatus.ERROR);

    expect(authState().error).toBe("Oops");
  });
});

describe("when the token expires during the session", () => {
  beforeEach(async () => {
    saveToken("saved", 3600);
    mockSpotify(() => ({ data: USER }));
    store.dispatch(startSession());
    await settled(RequestStatus.SUCCESS);
  });

  it("refreshes it once for concurrent requests, in Redux and in the storage", async () => {
    const requests = mockSpotify((request) => {
      if (isTokenRequest(request)) return { data: TOKEN };
      return request.token === "new" ? { data: USER } : unauthorized;
    });

    await Promise.all([getCurrentUser(), getCurrentUser()]);

    expect(requests.filter(isTokenRequest)).toHaveLength(1);
    expectToken("new");
    expect(authState().status).toBe(RequestStatus.SUCCESS);
  });

  it("uses the token another tab has already refreshed", async () => {
    saveToken("other-tab", 3600);
    const requests = mockSpotify(({ token }) =>
      token === "other-tab" ? { data: USER } : unauthorized
    );

    await getCurrentUser();

    expect(requests.filter(isTokenRequest)).toHaveLength(0);
    expectToken("other-tab");
  });

  it("keeps the session when another tab refreshes the token first", async () => {
    mockSpotify((request) => {
      if (isTokenRequest(request)) {
        // Spotify has replaced the refresh token for the other tab, and refuses the old one.
        localStorage.setItem("refresh_token", "other-refresh");
        localStorage.setItem("access_token", "other-tab");
        return refused;
      }
      return request.token === "other-tab" ? { data: USER } : unauthorized;
    });

    await getCurrentUser();

    expectToken("other-tab");
    expect(redirectTo).not.toHaveBeenCalled();
  });

  it("logs in again when the refresh is refused", async () => {
    mockSpotify((request) => (isTokenRequest(request) ? refused : unauthorized));

    await expect(getCurrentUser()).rejects.toThrow();
    await redirected();

    expectToken(undefined);
  });
});
