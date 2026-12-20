import { createMemoryHistory, type RouterHistory } from "@tanstack/react-router";
import { END } from "redux-saga";
import { toast } from "sonner";

import { type AppStore, setupStore } from "@/store/store";
import { createError, createPage, createPlaylistResponse } from "@/testing/fixtures";
import { mockSpotify } from "@/testing/mockSpotify";
import { RequestStatus } from "@/types/requests";

import {
  createPlaylist,
  loadPlaylists,
  selectPlaylists,
  selectPlaylistsInCreation,
  selectPlaylistsStatus
} from ".";

type Reply = Awaited<ReturnType<Parameters<typeof mockSpotify>[0]>>;

let store: AppStore;
let history: RouterHistory;

const names = () => selectPlaylists(store.getState()).map(({ name }) => name);
const inCreation = () => selectPlaylistsInCreation(store.getState()).map(({ name }) => name);
const created = (id: string, name: string): Reply => ({
  status: 201,
  data: createPlaylistResponse({ id, name })
});
const FAILURE: Reply = { status: 500, data: createError(500, "Oops") };

/** Answers a creation according to the name of the playlist, and the library with `library`. */
const mockCreation = (
  create: (name: string) => Reply | Promise<Reply>,
  library: () => Reply | Promise<Reply> = () => ({
    data: createPage([createPlaylistResponse({ id: "old", name: "Old" })])
  })
) =>
  mockSpotify(({ method, body }) =>
    method === "POST" ? create(JSON.parse(body!).name) : library()
  );

const loadLibrary = async () => {
  store.dispatch(loadPlaylists());
  await vi.waitFor(() =>
    expect(selectPlaylistsStatus(store.getState())).toBe(RequestStatus.SUCCESS)
  );
};

beforeEach(() => {
  vi.spyOn(toast, "success").mockReturnValue("");
  vi.spyOn(toast, "error").mockReturnValue("");
  history = createMemoryHistory({ initialEntries: ["/?q=ada"] });
  store = setupStore(undefined, history);
});

afterEach(() => {
  store.dispatch(END);
  vi.restoreAllMocks();
});

describe("creating a playlist", () => {
  it("shows it at once, then adds it on top of the library, opens it and says so", async () => {
    const reply = Promise.withResolvers<Reply>();
    mockCreation(() => reply.promise);
    await loadLibrary();

    store.dispatch(createPlaylist({ name: "New" }));
    expect(inCreation()).toEqual(["New"]);
    expect(names()).toEqual(["Old"]);
    expect(history.location.href).toBe("/?q=ada");
    expect(toast.success).not.toHaveBeenCalled();

    reply.resolve(created("new", "New"));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(toast.success).toHaveBeenCalledWith("Playlist created");
    expect(inCreation()).toEqual([]);
    expect(names()).toEqual(["New", "Old"]);
    expect(history.location.href).toBe("/playlists/new");
  });

  it("removes it with an error when Spotify rejects it, and opens nothing", async () => {
    mockCreation(() => FAILURE);
    await loadLibrary();

    store.dispatch(createPlaylist({ name: "New" }));
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());

    expect(toast.error).toHaveBeenCalledWith("Could not create the playlist", {
      description: "Oops"
    });
    expect(inCreation()).toEqual([]);
    expect(names()).toEqual(["Old"]);
    expect(history.location.href).toBe("/?q=ada");
  });

  it("handles several at the same time, even with the same name", async () => {
    const first = Promise.withResolvers<Reply>();
    const second = Promise.withResolvers<Reply>();
    const replies = [first, second];
    mockCreation(() => replies.shift()!.promise);

    store.dispatch(createPlaylist({ name: "New" }));
    store.dispatch(createPlaylist({ name: "New" }));
    expect(inCreation()).toEqual(["New", "New"]);

    second.resolve(created("second", "New"));
    await vi.waitFor(() => expect(names()).toEqual(["New"]));
    expect(inCreation()).toEqual(["New"]);

    first.resolve(FAILURE);
    await vi.waitFor(() => expect(inCreation()).toEqual([]));
    expect(selectPlaylists(store.getState()).map(({ id }) => id)).toEqual(["second"]);
  });

  it("lists it once when the library loads with it before the creation is confirmed", async () => {
    const reply = Promise.withResolvers<Reply>();
    mockCreation(
      () => reply.promise,
      () => ({
        data: createPage([
          createPlaylistResponse({ id: "old", name: "Old" }),
          createPlaylistResponse({ id: "new", name: "New" })
        ])
      })
    );
    store.dispatch(createPlaylist({ name: "New" }));
    await loadLibrary();

    reply.resolve(created("new", "New"));
    await vi.waitFor(() => expect(inCreation()).toEqual([]));

    expect(names()).toEqual(["New", "Old"]);
  });
});
