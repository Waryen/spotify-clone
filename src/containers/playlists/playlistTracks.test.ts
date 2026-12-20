import { END } from "redux-saga";
import { toast } from "sonner";

import { AppStore, setupStore } from "@/store/store";
import { createError, createPage, createPlaylistItem, createTrack } from "@/testing/fixtures";
import { mockSpotify } from "@/testing/mockSpotify";
import { RequestStatus } from "@/types/requests";

import {
  closePlaylistTracks,
  loadMorePlaylistTracks,
  loadPlaylistTracks,
  selectPlaylistTracks
} from ".";

let store: AppStore;

const tracksOf = (playlistId: string) => selectPlaylistTracks(store.getState(), playlistId);
const names = (playlistId: string) => tracksOf(playlistId).tracks.map(({ name }) => name);
const settled = (playlistId: string, status: RequestStatus) =>
  vi.waitFor(() => expect(tracksOf(playlistId).status).toBe(status));
const pageOf = (name: string, next: string | null = null) =>
  createPage([createPlaylistItem(createTrack({ name }))], next);

/** A page that holds nothing but a podcast episode. */
const LEFT_OUT = createPage([createPlaylistItem({ type: "episode" })], "next");
const offsets = (requests: { url: string }[]) =>
  requests.map(({ url }) => Number(new URL(url).searchParams.get("offset")));

beforeEach(() => {
  vi.spyOn(toast, "error").mockReturnValue("");
  store = setupStore();
});

afterEach(() => {
  store.dispatch(END);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("loading the tracks of a playlist", () => {
  it("adds one page each time more are asked for, in the order of the playlist", async () => {
    const requests = mockSpotify(({ url }) => ({
      data: url.includes("offset=0") ? pageOf("Zebra", "next") : pageOf("Apple")
    }));

    store.dispatch(loadPlaylistTracks("p1"));
    expect(tracksOf("p1")).toMatchObject({ status: RequestStatus.PENDING, tracks: [] });
    await settled("p1", RequestStatus.SUCCESS);
    expect(names("p1")).toEqual(["Zebra"]);
    expect(tracksOf("p1").hasMore).toBe(true);
    expect(offsets(requests)).toEqual([0]);

    // Scrolling can ask for the same page twice.
    store.dispatch(loadMorePlaylistTracks());
    store.dispatch(loadMorePlaylistTracks());
    expect(tracksOf("p1").status).toBe(RequestStatus.PENDING);
    expect(names("p1")).toEqual(["Zebra"]);
    await settled("p1", RequestStatus.SUCCESS);
    expect(names("p1")).toEqual(["Zebra", "Apple"]);
    expect(tracksOf("p1").hasMore).toBe(false);

    store.dispatch(loadMorePlaylistTracks());
    expect(tracksOf("p1").status).toBe(RequestStatus.SUCCESS);
    expect(offsets(requests)).toEqual([0, 100]);
  });

  it("goes on to the next page while all the items are left out", async () => {
    const requests = mockSpotify(({ url }) => ({
      data: url.includes("offset=200") ? pageOf("Song") : LEFT_OUT
    }));

    store.dispatch(loadPlaylistTracks("p1"));
    await settled("p1", RequestStatus.SUCCESS);

    expect(names("p1")).toEqual(["Song"]);
    expect(offsets(requests)).toEqual([0, 100, 200]);
  });

  it("keeps the tracks when the next page fails, even a denied one, and loads it again", async () => {
    mockSpotify(({ url }) => ({ data: pageOf("Zebra", url.includes("offset=0") ? "next" : null) }));
    store.dispatch(loadPlaylistTracks("p1"));
    await settled("p1", RequestStatus.SUCCESS);

    mockSpotify(() => ({ status: 403, data: createError(403, "Forbidden") }));
    store.dispatch(loadMorePlaylistTracks());
    await settled("p1", RequestStatus.ERROR);
    expect(names("p1")).toEqual(["Zebra"]);
    expect(tracksOf("p1").isDenied).toBe(false);
    expect(toast.error).toHaveBeenCalledOnce();

    const requests = mockSpotify(() => ({ data: pageOf("Apple") }));
    store.dispatch(loadMorePlaylistTracks());
    await settled("p1", RequestStatus.SUCCESS);
    expect(names("p1")).toEqual(["Zebra", "Apple"]);
    expect(offsets(requests)).toEqual([100]);
  });

  it("never adds the next page of a playlist to another one", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const requests = mockSpotify(async ({ url }) => {
      if (url.includes("/p2/")) return { data: pageOf("Second") };
      if (url.includes("offset=0")) return { data: pageOf("First", "next") };
      await promise;
      return { data: pageOf("Late") };
    });
    store.dispatch(loadPlaylistTracks("p1"));
    await settled("p1", RequestStatus.SUCCESS);
    store.dispatch(loadMorePlaylistTracks());
    await vi.waitFor(() => expect(requests).toHaveLength(2));

    store.dispatch(loadPlaylistTracks("p2"));
    await settled("p2", RequestStatus.SUCCESS);
    resolve();
    // Long enough for the late page to be added, if it were.
    await new Promise((done) => setTimeout(done, 50));

    expect(names("p2")).toEqual(["Second"]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("never gives the tracks of a playlist to another one", async () => {
    mockSpotify(() => ({ data: pageOf("Song") }));
    store.dispatch(loadPlaylistTracks("p1"));
    await settled("p1", RequestStatus.SUCCESS);

    expect(tracksOf("p2")).toMatchObject({ status: RequestStatus.IDLE, tracks: [] });
  });

  it("drops the previous playlist, and stops fetching its pages", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const requests = mockSpotify(async ({ url }) => {
      if (url.includes("/p2/")) return { data: pageOf("Second") };
      await promise;
      return { data: pageOf("First", "next") };
    });

    store.dispatch(loadPlaylistTracks("p1"));
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    store.dispatch(loadPlaylistTracks("p2"));
    await settled("p2", RequestStatus.SUCCESS);
    resolve();
    // Long enough for the next page to be asked for, if it were.
    await new Promise((done) => setTimeout(done, 50));

    expect(names("p2")).toEqual(["Second"]);
    expect(names("p1")).toEqual([]);
    expect(requests).toHaveLength(2);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("stops when the playlist is closed, and does not report its failure", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const requests = mockSpotify(async () => {
      await promise;
      return { status: 500, data: createError(500, "Oops") };
    });

    store.dispatch(loadPlaylistTracks("p1"));
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    store.dispatch(closePlaylistTracks());
    resolve();
    // Long enough for the failure to be reported, if it were.
    await new Promise((done) => setTimeout(done, 50));

    expect(tracksOf("p1").status).toBe(RequestStatus.IDLE);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("reports a failure, and can be tried again", async () => {
    mockSpotify(() => ({ status: 500, data: createError(500, "Oops") }));
    store.dispatch(loadPlaylistTracks("p1"));
    await settled("p1", RequestStatus.ERROR);
    expect(tracksOf("p1").isDenied).toBe(false);
    expect(toast.error).toHaveBeenCalledExactlyOnceWith("Could not load the tracks", {
      description: "Oops"
    });

    mockSpotify(() => ({ data: pageOf("Song") }));
    store.dispatch(loadMorePlaylistTracks());
    await settled("p1", RequestStatus.SUCCESS);

    expect(names("p1")).toEqual(["Song"]);
  });

  it("tells a denied access from a failure, until the next request", async () => {
    mockSpotify(() => ({ status: 403, data: createError(403, "Forbidden") }));
    store.dispatch(loadPlaylistTracks("p1"));
    await settled("p1", RequestStatus.ERROR);

    expect(tracksOf("p1").isDenied).toBe(true);
    expect(toast.error).not.toHaveBeenCalled();

    mockSpotify(() => ({ data: pageOf("Song") }));
    store.dispatch(loadPlaylistTracks("p2"));
    expect(tracksOf("p2").isDenied).toBe(false);
    await settled("p2", RequestStatus.SUCCESS);
  });

  it("reports no error when the session has expired: the user is sent to the login", async () => {
    // The login cannot start without a client ID, which shows that it was asked for.
    vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "");
    mockSpotify(() => ({ status: 401, data: createError(401, "Expired") }));

    store.dispatch(loadPlaylistTracks("p1"));
    await vi.waitFor(() =>
      expect(store.getState().authentication.status).toBe(RequestStatus.ERROR)
    );

    expect(tracksOf("p1").status).toBe(RequestStatus.PENDING);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
