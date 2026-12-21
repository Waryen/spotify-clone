import { END } from "redux-saga";
import { toast } from "sonner";

import { toTrack } from "@/services/spotify/mappers";
import { type AppStore, setupStore } from "@/store/store";
import {
  createError,
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  createTrack
} from "@/testing/fixtures";
import { type MockRequest, mockSpotify } from "@/testing/mockSpotify";
import { RequestStatus } from "@/types/requests";

import {
  addTrackToPlaylist,
  closePlaylistTracks,
  loadMorePlaylistTracks,
  loadPlaylists,
  loadWholePlaylistTracks,
  selectAddedUris,
  selectPlaylists,
  selectPlaylistsStatus,
  selectPlaylistTracks
} from ".";

type Reply = Awaited<ReturnType<Parameters<typeof mockSpotify>[0]>>;

let store: AppStore;

const FAILURE: Reply = { status: 500, data: createError(500, "Oops") };
const MIX = createPlaylistResponse({ id: "p1", name: "Mix", items: { total: 1 } });
const IN_PLAYLIST = createTrack({ id: "in", name: "In the playlist" });
const NEW = toTrack(createTrack({ id: "new", name: "New" }));
const OTHER = toTrack(createTrack({ id: "other", name: "Other" }));

const tracksOf = (playlistId = "p1") => selectPlaylistTracks(store.getState(), playlistId);
const names = () => tracksOf().tracks.map(({ name }) => name);
const trackCount = () => selectPlaylists(store.getState())[0].trackCount;
const settled = (status: RequestStatus) => vi.waitFor(() => expect(tracksOf().status).toBe(status));
const pageOf = (name: string, next: string | null = null) =>
  createPage([createPlaylistItem(createTrack({ id: name, name }))], next);
const offsets = (requests: MockRequest[]) =>
  requests
    .filter(({ url }) => url.includes("/items?"))
    .map(({ url }) => Number(new URL(url).searchParams.get("offset")));
const additions = (requests: MockRequest[]) =>
  requests.filter(({ method }) => method === "POST").map(({ url, body }) => [url, body]);

/** Answers the library with Mix, its tracks with one, and the additions with `add`. */
const mockPlaylist = (add: (uris: string[]) => Reply | Promise<Reply> = () => ({ status: 201 })) =>
  mockSpotify(({ method, url, body }) => {
    if (method === "POST") return add(JSON.parse(body!).uris);
    if (url.includes("/me/playlists")) return { data: createPage([MIX]) };
    return { data: createPage([createPlaylistItem(IN_PLAYLIST)]) };
  });

/** Loads the library and every track of Mix. */
const openMix = async () => {
  store.dispatch(loadPlaylists());
  await vi.waitFor(() =>
    expect(selectPlaylistsStatus(store.getState())).toBe(RequestStatus.SUCCESS)
  );
  store.dispatch(loadWholePlaylistTracks("p1"));
  await settled(RequestStatus.SUCCESS);
};

beforeEach(() => {
  vi.spyOn(toast, "success").mockReturnValue("");
  vi.spyOn(toast, "error").mockReturnValue("");
  store = setupStore();
});

afterEach(() => {
  store.dispatch(END);
  vi.restoreAllMocks();
});

describe("loading the whole playlist", () => {
  it("loads every page one after the other, without being asked for more", async () => {
    const requests = mockSpotify(({ url }) => {
      const offset = new URL(url).searchParams.get("offset");
      return { data: pageOf(`Page ${offset}`, offset === "200" ? null : "next") };
    });

    store.dispatch(loadWholePlaylistTracks("p1"));
    expect(tracksOf()).toMatchObject({ status: RequestStatus.PENDING, hasMore: false });

    await vi.waitFor(() => expect(tracksOf().hasMore).toBe(false));
    await settled(RequestStatus.SUCCESS);
    expect(names()).toEqual(["Page 0", "Page 100", "Page 200"]);
    expect(offsets(requests)).toEqual([0, 100, 200]);
  });

  it("stops at a page that fails, then goes on from it when asked to", async () => {
    let failing = true;
    const requests = mockSpotify(({ url }) => {
      const offset = new URL(url).searchParams.get("offset");
      if (offset === "100" && failing) return FAILURE;
      return { data: pageOf(`Page ${offset}`, offset === "200" ? null : "next") };
    });
    store.dispatch(loadWholePlaylistTracks("p1"));
    await settled(RequestStatus.ERROR);
    expect(names()).toEqual(["Page 0"]);
    expect(tracksOf().hasMore).toBe(true);
    expect(toast.error).toHaveBeenCalledOnce();

    failing = false;
    store.dispatch(loadMorePlaylistTracks());

    await vi.waitFor(() => expect(tracksOf().hasMore).toBe(false));
    await settled(RequestStatus.SUCCESS);
    expect(names()).toEqual(["Page 0", "Page 100", "Page 200"]);
    expect(offsets(requests)).toEqual([0, 100, 100, 200]);
  });

  it("stops loading the pages when the playlist is closed", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const requests = mockSpotify(async () => {
      await promise;
      return { data: pageOf("Page", "next") };
    });
    store.dispatch(loadWholePlaylistTracks("p1"));
    await vi.waitFor(() => expect(requests).toHaveLength(1));

    store.dispatch(closePlaylistTracks());
    resolve();
    // Long enough for the next page to be asked for, if it were.
    await new Promise((done) => setTimeout(done, 50));

    expect(requests).toHaveLength(1);
  });
});

describe("adding a track to a playlist", () => {
  it("puts it last and counts it at once, then says so when Spotify confirms", async () => {
    const confirmation = Promise.withResolvers<Reply>();
    const requests = mockPlaylist(() => confirmation.promise);
    await openMix();

    store.dispatch(addTrackToPlaylist({ playlistId: "p1", track: NEW }));

    expect(names()).toEqual(["In the playlist", "New"]);
    expect(trackCount()).toBe(2);
    expect(toast.success).not.toHaveBeenCalled();
    confirmation.resolve({ status: 201, data: { snapshot_id: "s2" } });

    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith("Added to Mix"));
    expect(names()).toEqual(["In the playlist", "New"]);
    expect(trackCount()).toBe(2);
    expect(additions(requests)).toEqual([
      [
        "https://api.spotify.com/v1/playlists/p1/items",
        JSON.stringify({ uris: ["spotify:track:new"] })
      ]
    ]);
  });

  it("takes it back, with the previous count, when Spotify rejects it", async () => {
    mockPlaylist(() => FAILURE);
    await openMix();

    store.dispatch(addTrackToPlaylist({ playlistId: "p1", track: NEW }));

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(toast.error).toHaveBeenCalledWith("Could not add “New” to Mix", {
      description: "Oops"
    });
    expect(names()).toEqual(["In the playlist"]);
    expect(trackCount()).toBe(1);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("takes back only the track that fails when several are added at once", async () => {
    const failure = Promise.withResolvers<Reply>();
    mockPlaylist(([uri]) => (uri === NEW.uri ? failure.promise : { status: 201 }));
    await openMix();

    store.dispatch(addTrackToPlaylist({ playlistId: "p1", track: NEW }));
    store.dispatch(addTrackToPlaylist({ playlistId: "p1", track: OTHER }));
    expect(names()).toEqual(["In the playlist", "New", "Other"]);
    expect(trackCount()).toBe(3);
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    failure.resolve(FAILURE);

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(names()).toEqual(["In the playlist", "Other"]);
    expect(trackCount()).toBe(2);
  });

  it("keeps showing it as added when the playlist reloads before Spotify confirms it", async () => {
    const confirmation = Promise.withResolvers<Reply>();
    mockPlaylist(() => confirmation.promise);
    await openMix();
    store.dispatch(addTrackToPlaylist({ playlistId: "p1", track: NEW }));

    store.dispatch(closePlaylistTracks());
    store.dispatch(loadWholePlaylistTracks("p1"));
    await settled(RequestStatus.SUCCESS);
    expect(names()).toEqual(["In the playlist"]);
    expect(selectAddedUris(store.getState(), "p1")).toEqual(new Set([IN_PLAYLIST.uri, NEW.uri]));
    confirmation.resolve({ status: 201 });

    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(names()).toEqual(["In the playlist", "New"]);
    expect(selectAddedUris(store.getState(), "p1")).toEqual(new Set([IN_PLAYLIST.uri, NEW.uri]));
  });

  it("keeps a copy that a reload has brought in when the addition then fails", async () => {
    const failure = Promise.withResolvers<Reply>();
    let reloaded = false;
    mockSpotify(({ method, url }) => {
      if (method === "POST") return failure.promise;
      if (url.includes("/me/playlists")) return { data: createPage([MIX]) };
      const tracks = reloaded
        ? [IN_PLAYLIST, createTrack({ id: "new", name: "New" })]
        : [IN_PLAYLIST];
      return { data: createPage(tracks.map(createPlaylistItem)) };
    });
    await openMix();
    store.dispatch(addTrackToPlaylist({ playlistId: "p1", track: NEW }));

    reloaded = true;
    store.dispatch(closePlaylistTracks());
    store.dispatch(loadWholePlaylistTracks("p1"));
    await settled(RequestStatus.SUCCESS);
    failure.resolve(FAILURE);

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(names()).toEqual(["In the playlist", "New"]);
  });

  it("counts it even when the playlist was closed in the meantime", async () => {
    const failure = Promise.withResolvers<Reply>();
    mockPlaylist(() => failure.promise);
    await openMix();

    store.dispatch(addTrackToPlaylist({ playlistId: "p1", track: NEW }));
    store.dispatch(closePlaylistTracks());
    expect(trackCount()).toBe(2);
    failure.resolve(FAILURE);

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(trackCount()).toBe(1);
    expect(tracksOf()).toMatchObject({ status: RequestStatus.IDLE, tracks: [] });
  });
});
