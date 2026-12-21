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
  loadMorePlaylistTracks,
  loadPlaylists,
  loadPlaylistTracks,
  removeTrackFromPlaylist,
  selectPlaylists,
  selectPlaylistsStatus,
  selectPlaylistTracks
} from ".";

type Reply = Awaited<ReturnType<Parameters<typeof mockSpotify>[0]>>;

let store: AppStore;

const FAILURE: Reply = { status: 500, data: createError(500, "Oops") };
const DONE: Reply = { data: { snapshot_id: "s2" } };
const MIX = createPlaylistResponse({ id: "p1", name: "Mix", items: { total: 4 } });
const [FIRST, SECOND, THIRD] = ["First", "Second", "Third"].map((name) =>
  createTrack({ id: name.toLowerCase(), name })
);
const track = (response: typeof FIRST) => toTrack(response);

const tracksOf = (playlistId = "p1") => selectPlaylistTracks(store.getState(), playlistId);
const names = () => tracksOf().tracks.map(({ name }) => name);
const trackCount = () => selectPlaylists(store.getState())[0].trackCount;
const removals = (requests: MockRequest[]) =>
  requests.filter(({ method }) => method === "DELETE").map(({ url, body }) => [url, body]);
const offsets = (requests: MockRequest[]) =>
  requests
    .filter(({ method, url }) => method === "GET" && url.includes("/items?"))
    .map(({ url }) => Number(new URL(url).searchParams.get("offset")));

interface Answers {
  /** The tracks of Mix, from an offset. */
  items?: (offset: number) => Reply | Promise<Reply>;
  /** The removals, by the URIs they remove. */
  remove?: (uris: string[]) => Reply | Promise<Reply>;
  add?: () => Reply | Promise<Reply>;
}

/** Answers the library with Mix, its tracks with First, Second, First and Third by default. */
const mockPlaylist = ({
  items = () => ({ data: createPage([FIRST, SECOND, FIRST, THIRD].map(createPlaylistItem)) }),
  remove = () => DONE,
  add = () => ({ status: 201, data: { snapshot_id: "s2" } })
}: Answers = {}) =>
  mockSpotify(({ method, url, body }) => {
    if (method === "POST") return add();
    if (method === "DELETE") {
      const { items: removed } = JSON.parse(body!) as { items: { uri: string }[] };
      return remove(removed.map(({ uri }) => uri));
    }
    if (url.includes("/me/playlists")) return { data: createPage([MIX]) };
    return items(Number(new URL(url).searchParams.get("offset")));
  });

/** Loads the library and the first page of Mix. */
const openMix = async () => {
  store.dispatch(loadPlaylists());
  await vi.waitFor(() =>
    expect(selectPlaylistsStatus(store.getState())).toBe(RequestStatus.SUCCESS)
  );
  store.dispatch(loadPlaylistTracks("p1"));
  await vi.waitFor(() => expect(tracksOf().status).toBe(RequestStatus.SUCCESS));
};

const remove = (response: typeof FIRST) =>
  store.dispatch(removeTrackFromPlaylist({ playlistId: "p1", track: track(response) }));

beforeEach(() => {
  vi.spyOn(toast, "success").mockReturnValue("");
  vi.spyOn(toast, "error").mockReturnValue("");
  store = setupStore();
});

afterEach(() => {
  store.dispatch(END);
  vi.restoreAllMocks();
});

describe("removing a track from a playlist", () => {
  it("takes out every occurrence and counts them at once, then says so when Spotify confirms", async () => {
    const confirmation = Promise.withResolvers<Reply>();
    const requests = mockPlaylist({ remove: () => confirmation.promise });
    await openMix();

    remove(FIRST);

    expect(names()).toEqual(["Second", "Third"]);
    expect(trackCount()).toBe(2);
    expect(toast.success).not.toHaveBeenCalled();
    confirmation.resolve(DONE);

    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledExactlyOnceWith("Removed from Mix")
    );
    expect(names()).toEqual(["Second", "Third"]);
    expect(trackCount()).toBe(2);
    expect(removals(requests)).toEqual([
      [
        "https://api.spotify.com/v1/playlists/p1/items",
        JSON.stringify({ items: [{ uri: FIRST.uri }] })
      ]
    ]);
  });

  it("puts every occurrence back in its place and restores the count when Spotify rejects it", async () => {
    mockPlaylist({ remove: () => FAILURE });
    await openMix();

    remove(FIRST);

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledExactlyOnceWith(
        "Could not remove “First” from Mix",
        expect.objectContaining({ description: "Oops" })
      )
    );
    expect(names()).toEqual(["First", "Second", "First", "Third"]);
    expect(trackCount()).toBe(4);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("puts back only the removal that fails among several", async () => {
    const failure = Promise.withResolvers<Reply>();
    mockPlaylist({ remove: ([uri]) => (uri === SECOND.uri ? failure.promise : DONE) });
    await openMix();

    remove(FIRST);
    remove(SECOND);
    remove(THIRD);
    expect(names()).toEqual([]);
    expect(trackCount()).toBe(0);
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
    failure.resolve(FAILURE);

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(names()).toEqual(["Second"]);
    expect(trackCount()).toBe(1);
  });

  it("loads the next page from where it now starts, once Spotify has removed the track", async () => {
    const requests = mockPlaylist({
      items: (offset) =>
        offset === 0
          ? { data: createPage([FIRST, SECOND, FIRST].map(createPlaylistItem), "next") }
          : { data: createPage([createPlaylistItem(THIRD)]) }
    });
    await openMix();

    remove(FIRST);
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    store.dispatch(loadMorePlaylistTracks());

    await vi.waitFor(() => expect(tracksOf().hasMore).toBe(false));
    expect(names()).toEqual(["Second", "Third"]);
    // Spotify's pages are 100 items long, and two of them are gone.
    expect(offsets(requests)).toEqual([0, 98]);
  });

  it("waits for a removal before loading the next page", async () => {
    const confirmation = Promise.withResolvers<Reply>();
    const requests = mockPlaylist({
      items: (offset) =>
        offset === 0
          ? { data: createPage([FIRST, SECOND].map(createPlaylistItem), "next") }
          : { data: createPage([createPlaylistItem(THIRD)]) },
      remove: () => confirmation.promise
    });
    await openMix();

    remove(FIRST);
    store.dispatch(loadMorePlaylistTracks());
    // Long enough for the next page to be asked for, if it were.
    await new Promise((done) => setTimeout(done, 50));
    expect(offsets(requests)).toEqual([0]);
    confirmation.resolve(DONE);

    await vi.waitFor(() => expect(tracksOf().hasMore).toBe(false));
    expect(names()).toEqual(["Second", "Third"]);
    expect(offsets(requests)).toEqual([0, 99]);
  });

  it("shows a track again when its removal fails after the playlist is opened again", async () => {
    const confirmation = Promise.withResolvers<Reply>();
    mockPlaylist({ remove: () => confirmation.promise });
    await openMix();
    remove(SECOND);

    store.dispatch(loadPlaylistTracks("p1"));
    confirmation.resolve(FAILURE);

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(tracksOf().status).toBe(RequestStatus.SUCCESS));
    expect(names()).toEqual(["First", "Second", "First", "Third"]);
  });

  it("waits for a page that is loading before asking Spotify, so that no track is skipped", async () => {
    const page = Promise.withResolvers<Reply>();
    const requests = mockPlaylist({
      items: (offset) =>
        offset === 0
          ? { data: createPage([FIRST, SECOND].map(createPlaylistItem), "next") }
          : offset === 100
            ? page.promise
            : { data: createPage([createPlaylistItem(THIRD)]) }
    });
    await openMix();
    store.dispatch(loadMorePlaylistTracks());
    await vi.waitFor(() => expect(offsets(requests)).toEqual([0, 100]));

    remove(FIRST);
    expect(names()).toEqual(["Second"]);
    // Long enough for the removal to be sent, if it were.
    await new Promise((done) => setTimeout(done, 50));
    expect(removals(requests)).toEqual([]);
    page.resolve({ data: createPage([FIRST, SECOND].map(createPlaylistItem), "next") });

    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    store.dispatch(loadMorePlaylistTracks());
    await vi.waitFor(() => expect(tracksOf().hasMore).toBe(false));
    expect(names()).toEqual(["Second", "Second", "Third"]);
    // The copy of the page that was on its way counts too.
    expect(trackCount()).toBe(2);
    // Two of the 200 items loaded are gone.
    expect(offsets(requests)).toEqual([0, 100, 198]);
  });

  it("waits for an addition of the track to the playlist before removing it, once", async () => {
    const addition = Promise.withResolvers<Reply>();
    const requests = mockPlaylist({ add: () => addition.promise });
    await openMix();
    store.dispatch(addTrackToPlaylist({ playlistId: "p1", track: track(SECOND) }));
    expect(trackCount()).toBe(5);

    remove(SECOND);
    remove(SECOND);
    // Long enough for the removal to be sent, if it were.
    await new Promise((done) => setTimeout(done, 50));
    expect(removals(requests)).toEqual([]);
    addition.resolve({ status: 201, data: { snapshot_id: "s2" } });

    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Removed from Mix"));
    // Long enough for a second removal to be sent, if it were.
    await new Promise((done) => setTimeout(done, 50));
    expect(removals(requests)).toHaveLength(1);
    expect(names()).toEqual(["First", "First", "Third"]);
    expect(trackCount()).toBe(3);
  });
});
