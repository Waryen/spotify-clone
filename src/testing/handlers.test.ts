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
} from "@/services/spotify";

import { PLAYLISTS, TRACKS, USER } from "./fixtures";

beforeEach(() => {
  connectSession({
    getAccessToken: () => "token",
    renewAccessToken: async () => undefined,
    end: () => {}
  });
});

describe("the default handlers", () => {
  it("answer every read of the Spotify client with the fixtures", async () => {
    const ids = (items: { id: string | null }[]) => items.map(({ id }) => id);

    expect((await getCurrentUser()).id).toBe(USER.id);
    expect(ids((await getPlaylists()).items)).toEqual(ids(PLAYLISTS));
    expect(ids((await getPlaylistTracks(PLAYLISTS[0].id)).items)).toEqual(ids(TRACKS));
    expect(ids((await searchTracks("ada")).items)).toEqual(ids(TRACKS));
  });

  it("accept every change", async () => {
    await expect(createPlaylist({ name: "Mix", description: "Mine" })).resolves.toMatchObject({
      name: "Mix",
      description: "Mine",
      ownerId: USER.id,
      trackCount: 0
    });
    await expect(addTracks("p1", [TRACKS[0].uri])).resolves.toBeUndefined();
    await expect(removeTracks("p1", [TRACKS[0].uri])).resolves.toBeUndefined();
    await expect(updatePlaylist("p1", { name: "Mix", description: "" })).resolves.toBeUndefined();
  });
});
