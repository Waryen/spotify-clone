import { END } from "redux-saga";
import { toast } from "sonner";

import { AppStore, setupStore } from "@/store/store";
import { createError, createPage, createPlaylistResponse } from "@/testing/fixtures";
import { mockSpotify } from "@/testing/mockSpotify";
import { RequestStatus } from "@/types/requests";

import { loadPlaylists, selectHasMorePlaylists, selectPlaylists, selectPlaylistsStatus } from ".";

let store: AppStore;

const names = () => selectPlaylists(store.getState()).map(({ name }) => name);
const hasMore = () => selectHasMorePlaylists(store.getState());
const pageOf = (names: string[], next: string | null = null) =>
  createPage(
    names.map((name) => createPlaylistResponse({ id: name, name })),
    next
  );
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
  it("adds one page each time it is asked, in Spotify's order, until the last one", async () => {
    const requests = mockSpotify(({ url }) => ({
      data: url.includes("offset=0") ? pageOf(["Zebra"], "next") : pageOf(["Apple"])
    }));

    store.dispatch(loadPlaylists());
    expect(selectPlaylistsStatus(store.getState())).toBe(RequestStatus.PENDING);
    await settled(RequestStatus.SUCCESS);
    expect(names()).toEqual(["Zebra"]);
    expect(hasMore()).toBe(true);
    expect(requests).toHaveLength(1);

    store.dispatch(loadPlaylists());
    expect(selectPlaylistsStatus(store.getState())).toBe(RequestStatus.PENDING);
    expect(names()).toEqual(["Zebra"]);
    await settled(RequestStatus.SUCCESS);
    expect(names()).toEqual(["Zebra", "Apple"]);
    expect(hasMore()).toBe(false);

    store.dispatch(loadPlaylists());
    expect(selectPlaylistsStatus(store.getState())).toBe(RequestStatus.SUCCESS);
    expect(requests).toHaveLength(2);
  });

  it("lists a playlist once when the library has shifted between two pages", async () => {
    mockSpotify(({ url }) => ({
      data: url.includes("offset=0") ? pageOf(["A", "B"], "next") : pageOf(["B", "C"])
    }));

    store.dispatch(loadPlaylists());
    await settled(RequestStatus.SUCCESS);
    store.dispatch(loadPlaylists());
    await settled(RequestStatus.SUCCESS);

    expect(names()).toEqual(["A", "B", "C"]);
  });

  it("goes on to the next page when a whole page is already listed", async () => {
    const requests = mockSpotify(({ url }) => ({
      data: url.includes("offset=100") ? pageOf(["B"]) : pageOf(["A"], "next")
    }));

    store.dispatch(loadPlaylists());
    await settled(RequestStatus.SUCCESS);
    store.dispatch(loadPlaylists());
    await settled(RequestStatus.SUCCESS);

    expect(names()).toEqual(["A", "B"]);
    expect(requests).toHaveLength(3);
  });

  it("keeps the playlists when the next page fails, and loads that page again", async () => {
    mockSpotify(({ url }) => ({
      data: pageOf(["Zebra"], url.includes("offset=0") ? "next" : null)
    }));
    store.dispatch(loadPlaylists());
    await settled(RequestStatus.SUCCESS);

    mockSpotify(() => ({ status: 500, data: createError(500, "Oops") }));
    store.dispatch(loadPlaylists());
    await settled(RequestStatus.ERROR);
    expect(names()).toEqual(["Zebra"]);

    const requests = mockSpotify(() => ({ data: pageOf(["Apple"]) }));
    store.dispatch(loadPlaylists());
    await settled(RequestStatus.SUCCESS);
    expect(names()).toEqual(["Zebra", "Apple"]);
    expect(requests.map(({ url }) => new URL(url).searchParams.get("offset"))).toEqual(["50"]);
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
