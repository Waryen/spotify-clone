import axios, { AxiosError, AxiosHeaders } from "axios";
import { END } from "redux-saga";

import { AppStore, setupStore } from "@/store/store";
import { RequestStatus } from "@/types/requests";

import { getToken, getUser, setAccessToken } from "./slice";

const TOKEN_RESPONSE = { access_token: "new-token", expires_in: 3600, refresh_token: "refresh" };

const spotifyError = (status: number, data: unknown) =>
  new AxiosError("Request failed", AxiosError.ERR_BAD_REQUEST, undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data
  });

let store: AppStore;

const authState = () => store.getState().authentication;
const settled = () => vi.waitFor(() => expect(authState().status).not.toBe(RequestStatus.PENDING));

beforeEach(() => {
  vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "client-id");
  vi.spyOn(console, "error").mockImplementation(() => {});
  localStorage.clear();
  store = setupStore();
});

afterEach(() => {
  // Stops the sagas, such as the periodic token refresh.
  store.dispatch(END);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("fetching the user", () => {
  test("stores the Spotify user", async () => {
    const get = vi
      .spyOn(axios, "get")
      .mockResolvedValue({ data: { id: "user-1", display_name: "Ada" } });

    store.dispatch(setAccessToken("token"));
    store.dispatch(getUser());
    await settled();

    expect(get).toHaveBeenCalledWith("https://api.spotify.com/v1/me", {
      headers: { Authorization: "Bearer token" }
    });
    expect(authState()).toMatchObject({
      status: RequestStatus.SUCCESS,
      user: { userId: "user-1", userName: "Ada" }
    });
  });

  test("reports the error when the request fails", async () => {
    vi.spyOn(axios, "get").mockRejectedValue(spotifyError(500, {}));

    store.dispatch(setAccessToken("token"));
    store.dispatch(getUser());
    await settled();

    expect(authState()).toMatchObject({ status: RequestStatus.ERROR, error: "Request failed" });
  });

  test("fails without an access token", async () => {
    store.dispatch(getUser());
    await settled();

    expect(authState()).toMatchObject({ status: RequestStatus.ERROR, error: "No access token" });
  });
});

describe("exchanging the authorization code", () => {
  test("stores the token", async () => {
    localStorage.setItem("code_verifier", "verifier");
    const post = vi.spyOn(axios, "post").mockResolvedValue({ data: TOKEN_RESPONSE });

    store.dispatch(getToken("code"));
    await settled();

    expect(Object.fromEntries(post.mock.calls[0][1] as URLSearchParams)).toMatchObject({
      client_id: "client-id",
      code: "code",
      code_verifier: "verifier"
    });
    expect(authState()).toMatchObject({ status: RequestStatus.SUCCESS, accessToken: "new-token" });
    expect(localStorage.getItem("access_token")).toBe("new-token");
    expect(localStorage.getItem("code_verifier")).toBeNull();
  });

  test("reports the error Spotify returns", async () => {
    localStorage.setItem("code_verifier", "verifier");
    vi.spyOn(axios, "post").mockRejectedValue(spotifyError(400, { error: "invalid_grant" }));

    store.dispatch(getToken("code"));
    await settled();

    expect(authState()).toMatchObject({ status: RequestStatus.ERROR, error: "invalid_grant" });
  });

  test("fails without a code verifier", async () => {
    const post = vi.spyOn(axios, "post");

    store.dispatch(getToken("code"));
    await settled();

    expect(authState().status).toBe(RequestStatus.ERROR);
    expect(post).not.toHaveBeenCalled();
  });

  test("handles only the first code", async () => {
    localStorage.setItem("code_verifier", "verifier");
    const post = vi.spyOn(axios, "post").mockResolvedValue({ data: TOKEN_RESPONSE });

    store.dispatch(getToken("code"));
    store.dispatch(getToken("code"));
    await vi.waitFor(() => expect(authState().accessToken).toBe("new-token"));

    expect(post).toHaveBeenCalledTimes(1);
  });
});
