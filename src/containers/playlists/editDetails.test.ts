import { END } from "redux-saga";
import { toast } from "sonner";

import { type AppStore, setupStore } from "@/store/store";
import { createError, createPage, createPlaylistResponse } from "@/testing/fixtures";
import { type MockRequest, mockSpotify } from "@/testing/mockSpotify";
import type { Playlist } from "@/types/models";
import { RequestStatus } from "@/types/requests";

import {
  canEditDetails,
  editPlaylistDetails,
  loadPlaylists,
  selectPlaylists,
  selectPlaylistsStatus
} from ".";

type Reply = Awaited<ReturnType<Parameters<typeof mockSpotify>[0]>>;

const FAILURE: Reply = { status: 500, data: createError(500, "Oops") };
const LIBRARY = [
  createPlaylistResponse({ id: "p1", name: "Mix", description: "Old songs" }),
  createPlaylistResponse({ id: "p2", name: "Focus", description: "Quiet songs" })
];

let store: AppStore;

const details = () =>
  selectPlaylists(store.getState()).map(({ name, description }) => ({ name, description }));
const MIX = { name: "Mix", description: "Old songs" };
const FOCUS = { name: "Focus", description: "Quiet songs" };

/** Answers the library, and each edit with `edit`. Returns the edits it receives. */
const mockEdits = async (edit: (request: MockRequest) => Reply | Promise<Reply>) => {
  const requests = mockSpotify((request) =>
    request.method === "PUT" ? edit(request) : { data: createPage(LIBRARY) }
  );
  store.dispatch(loadPlaylists());
  await vi.waitFor(() =>
    expect(selectPlaylistsStatus(store.getState())).toBe(RequestStatus.SUCCESS)
  );
  return () =>
    requests
      .filter(({ method }) => method === "PUT")
      .map(({ url, body }) => ({ url, ...JSON.parse(body!) }));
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

describe("who can edit the details of a playlist", () => {
  const playlist = (overrides: Partial<Playlist>): Playlist => ({
    id: "p1",
    name: "Mix",
    description: "",
    ownerId: "user-1",
    ownerName: "Ada",
    isCollaborative: false,
    ...overrides
  });

  it("is only its owner, even when it is collaborative", () => {
    expect(canEditDetails(playlist({}), "user-1")).toBe(true);
    expect(canEditDetails(playlist({ isCollaborative: true }), "user-1")).toBe(true);
    expect(canEditDetails(playlist({}), "user-2")).toBe(false);
    expect(canEditDetails(playlist({ isCollaborative: true }), "user-2")).toBe(false);
    expect(canEditDetails(playlist({}), undefined)).toBe(false);
    expect(canEditDetails(undefined, "user-1")).toBe(false);
  });
});

describe("editing the details of a playlist", () => {
  it("shows them at once, then sends them to Spotify and says so", async () => {
    const reply = Promise.withResolvers<Reply>();
    const edits = await mockEdits(() => reply.promise);

    store.dispatch(editPlaylistDetails({ playlistId: "p1", name: "Rock", description: "Loud" }));

    expect(details()).toEqual([{ name: "Rock", description: "Loud" }, FOCUS]);
    expect(toast.success).not.toHaveBeenCalled();
    reply.resolve({ status: 200 });
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith("Rock saved"));
    expect(details()).toEqual([{ name: "Rock", description: "Loud" }, FOCUS]);
    expect(edits()).toEqual([
      {
        url: "https://api.spotify.com/v1/playlists/p1",
        name: "Rock",
        description: "Loud"
      }
    ]);
  });

  it("puts the description on one line at once, as Spotify will", async () => {
    await mockEdits(() => ({ status: 200 }));

    store.dispatch(
      editPlaylistDetails({ playlistId: "p1", name: "Rock", description: "Loud\n\nsongs\n" })
    );

    expect(details()[0]).toEqual({ name: "Rock", description: "Loud songs" });
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
  });

  it("puts the old details back with an error when Spotify rejects them", async () => {
    await mockEdits(() => FAILURE);

    store.dispatch(editPlaylistDetails({ playlistId: "p1", name: "Rock", description: "" }));

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(toast.error).toHaveBeenCalledWith("Could not save the details of Mix", {
      description: "Oops"
    });
    expect(details()).toEqual([MIX, FOCUS]);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("sends the edits of a playlist one after the other, and keeps the last that succeeds", async () => {
    const replies = [Promise.withResolvers<Reply>(), Promise.withResolvers<Reply>()];
    let received = 0;
    const edits = await mockEdits(() => replies[received++].promise);

    store.dispatch(editPlaylistDetails({ playlistId: "p1", name: "Rock", description: "" }));
    store.dispatch(editPlaylistDetails({ playlistId: "p1", name: "Jazz", description: "" }));
    expect(details()[0].name).toBe("Jazz");
    // The second one waits for Spotify to answer the first one.
    await vi.waitFor(() => expect(edits()).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(edits()).toHaveLength(1);

    replies[0].resolve({ status: 200 });
    await vi.waitFor(() => expect(edits()).toHaveLength(2));
    expect(details()[0].name).toBe("Jazz");
    replies[1].resolve(FAILURE);

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(toast.error).toHaveBeenCalledWith("Could not save the details of Rock", {
      description: "Oops"
    });
    expect(details()).toEqual([{ name: "Rock", description: "" }, FOCUS]);
  });

  it("keeps a later edit when an earlier one fails", async () => {
    const replies = [Promise.withResolvers<Reply>(), Promise.withResolvers<Reply>()];
    let received = 0;
    await mockEdits(() => replies[received++].promise);

    store.dispatch(editPlaylistDetails({ playlistId: "p1", name: "Rock", description: "" }));
    store.dispatch(editPlaylistDetails({ playlistId: "p1", name: "Jazz", description: "" }));
    replies[0].resolve(FAILURE);
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(details()[0].name).toBe("Jazz");

    replies[1].resolve({ status: 200 });
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(details()).toEqual([{ name: "Jazz", description: "" }, FOCUS]);
  });

  it("does not make the edits of different playlists wait for each other", async () => {
    const mix = Promise.withResolvers<Reply>();
    const edits = await mockEdits(({ url }) =>
      url.endsWith("/p1") ? mix.promise : { status: 200 }
    );

    store.dispatch(editPlaylistDetails({ playlistId: "p1", name: "Rock", description: "" }));
    store.dispatch(editPlaylistDetails({ playlistId: "p2", name: "Calm", description: "" }));

    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith("Calm saved"));
    expect(edits()).toHaveLength(2);
    mix.resolve({ status: 200 });
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
  });
});
