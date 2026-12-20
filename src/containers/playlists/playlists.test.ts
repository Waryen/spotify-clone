import { END } from "redux-saga";
import { toast } from "sonner";

import { AppStore, setupStore } from "@/store/store";
import { createError, createPage, createPlaylistResponse } from "@/testing/fixtures";
import { mockSpotify } from "@/testing/mockSpotify";
import { RequestStatus } from "@/types/requests";

import { loadPlaylists, selectPlaylists, selectPlaylistsStatus } from ".";

let store: AppStore;

const names = () => selectPlaylists(store.getState()).map(({ name }) => name);
const settled = (status: RequestStatus) =>
  vi.waitFor(() => expect(selectPlaylistsStatus(store.getState())).toBe(status));

beforeEach(() => {
  vi.spyOn(toast, "error").mockReturnValue("");
  store = setupStore();
});

afterEach(() => {
  store.dispatch(END);
  vi.restoreAllMocks();
});

describe("loading the playlists", () => {
  it("keeps every page, in Spotify's order", async () => {
    const page = (name: string, next: string | null) =>
      createPage([createPlaylistResponse({ id: name, name })], next);
    mockSpotify(({ url }) => ({
      data: url.includes("offset=0") ? page("Zebra", "next") : page("Apple", null)
    }));

    store.dispatch(loadPlaylists());
    expect(selectPlaylistsStatus(store.getState())).toBe(RequestStatus.PENDING);
    await settled(RequestStatus.SUCCESS);

    expect(names()).toEqual(["Zebra", "Apple"]);
  });

  it("sends one request when it is asked twice", async () => {
    const requests = mockSpotify(() => ({ data: createPage([createPlaylistResponse()]) }));

    // React's strict mode runs effects twice.
    store.dispatch(loadPlaylists());
    store.dispatch(loadPlaylists());
    await settled(RequestStatus.SUCCESS);

    expect(requests).toHaveLength(1);
  });

  it("reports a failure, and can be tried again", async () => {
    mockSpotify(() => ({ status: 500, data: createError(500, "Oops") }));
    store.dispatch(loadPlaylists());
    await settled(RequestStatus.ERROR);
    expect(toast.error).toHaveBeenCalledExactlyOnceWith("Could not load your playlists", {
      description: "Oops"
    });

    mockSpotify(() => ({ data: createPage([createPlaylistResponse({ name: "Mix" })]) }));
    store.dispatch(loadPlaylists());
    await settled(RequestStatus.SUCCESS);

    expect(names()).toEqual(["Mix"]);
  });

  it("reports no error when the session has expired: the user is sent to the login", async () => {
    // The login cannot start without a client ID, which shows that it was asked for.
    vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "");
    mockSpotify(() => ({ status: 401, data: createError(401, "Expired") }));

    store.dispatch(loadPlaylists());
    await vi.waitFor(() =>
      expect(store.getState().authentication.status).toBe(RequestStatus.ERROR)
    );
    vi.unstubAllEnvs();

    expect(selectPlaylistsStatus(store.getState())).toBe(RequestStatus.PENDING);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
