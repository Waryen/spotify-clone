import { createPlaylistResponse, createTrack } from "@/testing/fixtures";
import { mockSpotify } from "@/testing/mockSpotify";

import {
  addTracks,
  connectSession,
  createPlaylist,
  getCurrentUser,
  getPlaylists,
  getPlaylistTracks,
  removeTracks,
  searchTracks,
  updatePlaylist
} from ".";

const API = "https://api.spotify.com/v1";

const playlistResponse = createPlaylistResponse({
  id: "p1",
  name: "Mix",
  description: "My mix",
  images: [{ url: "large.jpg" }, { url: "small.jpg" }],
  items: { total: 12 }
});
const playlist = {
  id: "p1",
  name: "Mix",
  description: "My mix",
  imageUrl: "large.jpg",
  url: "https://open.spotify.com/playlist/p1",
  ownerId: "user-1",
  ownerName: "Ada",
  isCollaborative: false,
  trackCount: 12
};

const trackResponse = (id: string) =>
  createTrack({
    id,
    duration_ms: 1000,
    album: { name: "Album", images: [{ url: "cover.jpg" }] }
  });
const track = (id: string) => ({
  id,
  uri: `spotify:track:${id}`,
  name: `Track ${id}`,
  artists: ["Ada", "Grace"],
  album: "Album",
  imageUrl: "cover.jpg",
  url: `https://open.spotify.com/track/${id}`,
  durationMs: 1000
});

const query = (url: string) => Object.fromEntries(new URL(url).searchParams);

beforeEach(() => {
  connectSession({
    getAccessToken: () => "token",
    renewAccessToken: async () => undefined,
    end: () => {}
  });
});

describe("getCurrentUser", () => {
  it("maps the user", async () => {
    const requests = mockSpotify(() => ({ data: { id: "user-1", display_name: "Ada" } }));

    await expect(getCurrentUser()).resolves.toEqual({ id: "user-1", name: "Ada" });
    expect(requests[0]).toMatchObject({ method: "GET", url: `${API}/me` });
  });

  it("falls back to the id when the user has no display name", async () => {
    mockSpotify(() => ({ data: { id: "user-1", display_name: null } }));

    await expect(getCurrentUser()).resolves.toEqual({ id: "user-1", name: "user-1" });
  });
});

describe("getPlaylists", () => {
  it("returns a page of playlists and the cursor of the next one", async () => {
    const requests = mockSpotify(({ url }) => ({
      data:
        query(url).offset === "0"
          ? { items: [playlistResponse], next: `${API}/me/playlists?offset=50` }
          : { items: [{ ...playlistResponse, id: "p2" }], next: null }
    }));

    const first = await getPlaylists();
    expect(first).toEqual({ items: [playlist], nextCursor: 50 });
    await expect(getPlaylists(first.nextCursor)).resolves.toEqual({
      items: [{ ...playlist, id: "p2" }],
      nextCursor: undefined
    });
    expect(requests.map(({ url }) => url)).toEqual([
      `${API}/me/playlists?limit=50&offset=0`,
      `${API}/me/playlists?limit=50&offset=50`
    ]);
  });

  it("stops at a page that does not say whether there is a next one", async () => {
    mockSpotify(() => ({ data: { items: [] } }));

    await expect(getPlaylists()).resolves.toEqual({ items: [], nextCursor: undefined });
  });

  it("maps a playlist without description, images or items", async () => {
    const { items, ...rest } = playlistResponse;
    mockSpotify(() => ({
      data: { items: [{ ...rest, description: null, images: null }], next: null }
    }));

    expect((await getPlaylists()).items).toEqual([
      { ...playlist, description: "", imageUrl: undefined, trackCount: undefined }
    ]);
  });
});

describe("the details of a playlist", () => {
  const detailsOf = async (overrides: Parameters<typeof createPlaylistResponse>[0]) => {
    mockSpotify(() => ({ data: { items: [createPlaylistResponse(overrides)], next: null } }));
    return (await getPlaylists()).items[0];
  };

  it("falls back to the id of an owner who has no display name", async () => {
    const { ownerName } = await detailsOf({ owner: { id: "user-2", display_name: null } });

    expect(ownerName).toBe("user-2");
  });

  it("decodes the description, which Spotify sends as HTML", async () => {
    const { description } = await detailsOf({
      description: 'Rock &amp; roll, it&#x27;s <a href="https://example.com">here</a>'
    });

    expect(description).toBe("Rock & roll, it's here");
  });
});

describe("createPlaylist", () => {
  it("creates a playlist for the current user", async () => {
    const requests = mockSpotify(() => ({ status: 201, data: playlistResponse }));

    await expect(createPlaylist({ name: "Mix", description: "My mix" })).resolves.toEqual(playlist);
    expect(requests[0]).toMatchObject({ method: "POST", url: `${API}/me/playlists` });
    expect(JSON.parse(requests[0].body!)).toEqual({ name: "Mix", description: "My mix" });
  });

  it("leaves out an empty description", async () => {
    const requests = mockSpotify(() => ({ status: 201, data: playlistResponse }));

    await createPlaylist({ name: "Mix", description: "" });

    expect(JSON.parse(requests[0].body!)).toEqual({ name: "Mix" });
  });

  it("puts the description on one line: Spotify does not accept line breaks", async () => {
    const requests = mockSpotify(() => ({ status: 201, data: playlistResponse }));

    await createPlaylist({ name: "Mix", description: "One \n\ntwo\r\nthree\n" });

    expect(JSON.parse(requests[0].body!).description).toBe("One two three");
  });
});

describe("updatePlaylist", () => {
  it("changes the name and the description of a playlist", async () => {
    const requests = mockSpotify(() => ({ status: 200 }));

    await expect(
      updatePlaylist("p/1", { name: "Mix", description: "My mix" })
    ).resolves.toBeUndefined();
    expect(requests[0]).toMatchObject({ method: "PUT", url: `${API}/playlists/p%2F1` });
    expect(JSON.parse(requests[0].body!)).toEqual({ name: "Mix", description: "My mix" });
  });

  it("sends an empty description as it is, which Spotify ignores", async () => {
    const requests = mockSpotify(() => ({ status: 200 }));

    await updatePlaylist("p1", { name: "Mix", description: "" });

    expect(JSON.parse(requests[0].body!)).toEqual({ name: "Mix", description: "" });
  });

  it("puts the description on one line, as when creating a playlist", async () => {
    const requests = mockSpotify(() => ({ status: 200 }));

    await updatePlaylist("p1", { name: "Mix", description: "One \n\ntwo\r\nthree\n" });

    expect(JSON.parse(requests[0].body!).description).toBe("One two three");
  });
});

describe("getPlaylistTracks", () => {
  it("returns a page of tracks and the cursor of the next one", async () => {
    const requests = mockSpotify(({ url }) => ({
      data:
        query(url).offset === "0"
          ? { items: [{ item: trackResponse("1") }], next: "next" }
          : { items: [{ item: trackResponse("2") }], next: null }
    }));

    const first = await getPlaylistTracks("p1");
    expect(first).toEqual({ items: [track("1")], nextCursor: 100 });
    await expect(getPlaylistTracks("p1", first.nextCursor)).resolves.toEqual({
      items: [track("2")],
      nextCursor: undefined
    });
    expect(requests.map(({ url }) => url)).toEqual([
      `${API}/playlists/p1/items?limit=100&offset=0`,
      `${API}/playlists/p1/items?limit=100&offset=100`
    ]);
  });

  it("skips unavailable tracks and podcast episodes, which the cursor still counts", async () => {
    mockSpotify(({ url }) => ({
      data: {
        items: [
          { item: null },
          { item: { ...trackResponse("e"), type: "episode" } },
          { item: trackResponse("1") }
        ],
        next: query(url).offset === "0" ? "next" : null
      }
    }));

    await expect(getPlaylistTracks("p1")).resolves.toEqual({
      items: [track("1")],
      nextCursor: 100
    });
  });

  it("identifies a local file, which has no Spotify id or link, by its URI", async () => {
    const uri = "spotify:local:Ada:Album:Song:10";
    mockSpotify(() => ({
      data: {
        items: [
          {
            item: {
              ...trackResponse("1"),
              id: null,
              uri,
              external_urls: {},
              album: { name: "Album", images: [] }
            }
          }
        ],
        next: null
      }
    }));

    expect((await getPlaylistTracks("p1")).items).toEqual([
      { ...track("1"), id: uri, uri, url: undefined, imageUrl: undefined }
    ]);
  });

  it("escapes the playlist id, which can come from the URL", async () => {
    const requests = mockSpotify(() => ({ data: { items: [], next: null } }));

    await getPlaylistTracks("../me?x");

    expect(requests[0].url).toContain(`${API}/playlists/..%2Fme%3Fx/items`);
  });
});

describe("changing the tracks of a playlist", () => {
  it("adds tracks", async () => {
    const requests = mockSpotify(() => ({ status: 201, data: { snapshot_id: "s2" } }));

    await expect(addTracks("p1", ["spotify:track:1"])).resolves.toBeUndefined();
    expect(requests[0]).toMatchObject({ method: "POST", url: `${API}/playlists/p1/items` });
    expect(JSON.parse(requests[0].body!)).toEqual({ uris: ["spotify:track:1"] });
  });

  it("removes tracks", async () => {
    const requests = mockSpotify(() => ({ data: { snapshot_id: "s2" } }));

    await expect(removeTracks("p1", ["spotify:track:1"])).resolves.toBeUndefined();
    expect(requests[0]).toMatchObject({ method: "DELETE", url: `${API}/playlists/p1/items` });
    expect(JSON.parse(requests[0].body!)).toEqual({ items: [{ uri: "spotify:track:1" }] });
  });
});

describe("searchTracks", () => {
  it("returns a page of tracks and the cursor of the next one", async () => {
    const requests = mockSpotify(({ url }) => ({
      data: {
        tracks:
          query(url).offset === "0"
            ? { items: [trackResponse("1")], next: "next" }
            : { items: [trackResponse("2")], next: null }
      }
    }));

    const first = await searchTracks("daft punk");
    expect(first).toEqual({ items: [track("1")], nextCursor: 10 });
    await expect(searchTracks("daft punk", first.nextCursor)).resolves.toEqual({
      items: [track("2")],
      nextCursor: undefined
    });

    expect(requests.map(({ url }) => query(url))).toEqual([
      { q: "daft punk", type: "track", limit: "10", offset: "0" },
      { q: "daft punk", type: "track", limit: "10", offset: "10" }
    ]);
  });

  it("stops at the last result Spotify can return", async () => {
    mockSpotify(() => ({ data: { tracks: { items: [], next: "next" } } }));

    await expect(searchTracks("a", 980)).resolves.toMatchObject({ nextCursor: 990 });
    await expect(searchTracks("a", 990)).resolves.toMatchObject({ nextCursor: undefined });
  });

  it("can be cancelled", async () => {
    mockSpotify(() => ({ data: { tracks: { items: [], next: null } } }));

    await expect(searchTracks("a", 0, AbortSignal.abort())).rejects.toThrow("canceled");
  });
});
