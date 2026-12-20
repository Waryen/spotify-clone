import { END } from "redux-saga";
import { toast } from "sonner";

import { AppStore, setupStore } from "@/store/store";
import { createError, createPage, createTrack } from "@/testing/fixtures";
import { mockSpotify } from "@/testing/mockSpotify";
import { RequestStatus } from "@/types/requests";

import { closeSearch, loadMoreResults, searchForTracks, selectSearchResults } from ".";

let store: AppStore;

const resultsOf = (query: string) => selectSearchResults(store.getState(), query);
const names = (query: string) => resultsOf(query).tracks.map(({ name }) => name);
const settled = (query: string, status: RequestStatus) =>
  vi.waitFor(() => expect(resultsOf(query).status).toBe(status));
const pageOf = (name: string, next: string | null = null) => ({
  tracks: createPage([createTrack({ name })], next)
});
const param = (url: string, name: string) => new URL(url).searchParams.get(name);
const offsets = (requests: { url: string }[]) =>
  requests.map(({ url }) => Number(param(url, "offset")));

beforeEach(() => {
  vi.spyOn(toast, "error").mockReturnValue("");
  store = setupStore();
});

afterEach(() => {
  store.dispatch(END);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("searching for tracks", () => {
  it("adds one page each time more are asked for, until there are none left", async () => {
    const requests = mockSpotify(({ url }) => ({
      data: param(url, "offset") === "0" ? pageOf("Zebra", "next") : pageOf("Apple")
    }));

    store.dispatch(searchForTracks("ada"));
    expect(resultsOf("ada")).toMatchObject({ status: RequestStatus.PENDING, tracks: [] });
    await settled("ada", RequestStatus.SUCCESS);
    expect(names("ada")).toEqual(["Zebra"]);
    expect(resultsOf("ada").hasMore).toBe(true);
    expect(requests.map(({ url }) => param(url, "q"))).toEqual(["ada"]);

    // Scrolling can ask for the same page twice.
    store.dispatch(loadMoreResults());
    store.dispatch(loadMoreResults());
    expect(resultsOf("ada").status).toBe(RequestStatus.PENDING);
    await settled("ada", RequestStatus.SUCCESS);
    expect(names("ada")).toEqual(["Zebra", "Apple"]);
    expect(resultsOf("ada").hasMore).toBe(false);

    store.dispatch(loadMoreResults());
    expect(resultsOf("ada").status).toBe(RequestStatus.SUCCESS);
    expect(offsets(requests)).toEqual([0, 10]);
  });

  it("drops the previous search, even when it answers last", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const requests = mockSpotify(async ({ url }) => {
      if (param(url, "q") === "new") return { data: pageOf("New") };
      await promise;
      return { data: pageOf("Old", "next") };
    });

    store.dispatch(searchForTracks("old"));
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    store.dispatch(searchForTracks("new"));
    await settled("new", RequestStatus.SUCCESS);
    resolve();
    // Long enough for the late results to be added, if they were.
    await new Promise((done) => setTimeout(done, 50));

    expect(names("new")).toEqual(["New"]);
    expect(resultsOf("old")).toMatchObject({ status: RequestStatus.IDLE, tracks: [] });
    expect(requests).toHaveLength(2);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("never adds the next page of a search to another one", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const requests = mockSpotify(async ({ url }) => {
      if (param(url, "q") === "new") return { data: pageOf("New") };
      if (param(url, "offset") === "0") return { data: pageOf("Old", "next") };
      await promise;
      return { data: pageOf("Late") };
    });
    store.dispatch(searchForTracks("old"));
    await settled("old", RequestStatus.SUCCESS);
    store.dispatch(loadMoreResults());
    await vi.waitFor(() => expect(requests).toHaveLength(2));

    store.dispatch(searchForTracks("new"));
    await settled("new", RequestStatus.SUCCESS);
    resolve();
    // Long enough for the late page to be added, if it were.
    await new Promise((done) => setTimeout(done, 50));

    expect(names("new")).toEqual(["New"]);
  });

  it("stops when the search is closed, and does not report its failure", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const requests = mockSpotify(async () => {
      await promise;
      return { status: 500, data: createError(500, "Oops") };
    });

    store.dispatch(searchForTracks("ada"));
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    store.dispatch(closeSearch());
    resolve();
    // Long enough for the failure to be reported, if it were.
    await new Promise((done) => setTimeout(done, 50));

    expect(resultsOf("ada").status).toBe(RequestStatus.IDLE);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("reports a failure, and can be tried again", async () => {
    mockSpotify(() => ({ status: 500, data: createError(500, "Oops") }));
    store.dispatch(searchForTracks("ada"));
    await settled("ada", RequestStatus.ERROR);
    expect(toast.error).toHaveBeenCalledExactlyOnceWith("Could not load the results", {
      description: "Oops"
    });

    mockSpotify(() => ({ data: pageOf("Song") }));
    store.dispatch(loadMoreResults());
    await settled("ada", RequestStatus.SUCCESS);

    expect(names("ada")).toEqual(["Song"]);
  });

  it("keeps the results when the next page fails, and loads that page again", async () => {
    mockSpotify(() => ({ data: pageOf("Zebra", "next") }));
    store.dispatch(searchForTracks("ada"));
    await settled("ada", RequestStatus.SUCCESS);

    mockSpotify(() => ({ status: 500, data: createError(500, "Oops") }));
    store.dispatch(loadMoreResults());
    await settled("ada", RequestStatus.ERROR);
    expect(names("ada")).toEqual(["Zebra"]);

    const requests = mockSpotify(() => ({ data: pageOf("Apple") }));
    store.dispatch(loadMoreResults());
    await settled("ada", RequestStatus.SUCCESS);
    expect(names("ada")).toEqual(["Zebra", "Apple"]);
    expect(offsets(requests)).toEqual([10]);
  });

  it("reports no error when the session has expired: the user is sent to the login", async () => {
    // The login cannot start without a client ID, which shows that it was asked for.
    vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "");
    mockSpotify(() => ({ status: 401, data: createError(401, "Expired") }));

    store.dispatch(searchForTracks("ada"));
    await vi.waitFor(() =>
      expect(store.getState().authentication.status).toBe(RequestStatus.ERROR)
    );

    expect(resultsOf("ada").status).toBe(RequestStatus.PENDING);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
