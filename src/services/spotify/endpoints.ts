import type { Playlist, Track, User } from "@/types/models";

import { request } from "./client";
import { toPlaylist, toTrack, toUser } from "./mappers";
import { fetchAllPages } from "./pagination";
import type {
  Page,
  PlaylistItemResponse,
  PlaylistResponse,
  TrackResponse,
  UserResponse
} from "./responses";

// The largest pages Spotify accepts.
const PLAYLISTS_LIMIT = 50;
const PLAYLIST_ITEMS_LIMIT = 100;
const SEARCH_LIMIT = 10;
/** Spotify does not return search results past this one. */
const SEARCH_MAX_RESULTS = 1000;

const itemsUrl = (playlistId: string) => `/playlists/${encodeURIComponent(playlistId)}/items`;

export const getCurrentUser = async (): Promise<User> =>
  toUser(await request<UserResponse>({ url: "/me" }));

/** The playlists the current user owns or follows. */
export const getPlaylists = async (): Promise<Playlist[]> =>
  (await fetchAllPages<PlaylistResponse>("/me/playlists", PLAYLISTS_LIMIT)).map(toPlaylist);

export interface NewPlaylist {
  name: string;
  description?: string;
}

export const createPlaylist = async ({ name, description }: NewPlaylist): Promise<Playlist> =>
  toPlaylist(
    await request<PlaylistResponse>({
      method: "POST",
      url: "/me/playlists",
      data: { name, description: description || undefined }
    })
  );

/** The tracks of a playlist, without its podcast episodes and unavailable items. */
export const getPlaylistTracks = async (
  playlistId: string,
  signal?: AbortSignal
): Promise<Track[]> => {
  const items = await fetchAllPages<PlaylistItemResponse>(
    itemsUrl(playlistId),
    PLAYLIST_ITEMS_LIMIT,
    signal
  );
  return items
    .map(({ item }) => item)
    .filter((item): item is TrackResponse => item?.type === "track")
    .map(toTrack);
};

/** Adds tracks, at most 100, at the end of a playlist. */
export const addTracks = async (playlistId: string, uris: string[]): Promise<void> => {
  await request({ method: "POST", url: itemsUrl(playlistId), data: { uris } });
};

/** Removes every occurrence of tracks, at most 100, from a playlist. */
export const removeTracks = async (playlistId: string, uris: string[]): Promise<void> => {
  await request({
    method: "DELETE",
    url: itemsUrl(playlistId),
    data: { items: uris.map((uri) => ({ uri })) }
  });
};

export interface SearchPage {
  tracks: Track[];
  /** Pass it to `searchTracks` to get the next page. Undefined on the last one. */
  nextCursor?: number;
}

export const searchTracks = async (query: string, cursor = 0): Promise<SearchPage> => {
  const { tracks } = await request<{ tracks: Page<TrackResponse> }>({
    url: "/search",
    params: { q: query, type: "track", limit: SEARCH_LIMIT, offset: cursor }
  });
  const next = cursor + SEARCH_LIMIT;
  const hasNext = tracks.next !== null && next + SEARCH_LIMIT <= SEARCH_MAX_RESULTS;
  return { tracks: tracks.items.map(toTrack), nextCursor: hasNext ? next : undefined };
};
