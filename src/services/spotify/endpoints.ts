import type { Playlist, Track, User } from "@/types/models";
import type { ListPage } from "@/types/pagination";

import { request } from "./client";
import { toPlaylist, toTrack, toUser } from "./mappers";
import { fetchPage } from "./pagination";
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

const playlistUrl = (playlistId: string) => `/playlists/${encodeURIComponent(playlistId)}`;
const itemsUrl = (playlistId: string) => `${playlistUrl(playlistId)}/items`;

export const getCurrentUser = async (): Promise<User> =>
  toUser(await request<UserResponse>({ url: "/me" }));

// Each list is returned one page at a time: pass the `nextCursor` of a page to get the next one.

/** The playlists the current user owns or follows. */
export const getPlaylists = async (
  cursor = 0,
  signal?: AbortSignal
): Promise<ListPage<Playlist>> => {
  const { items, nextCursor } = await fetchPage<PlaylistResponse>({
    url: "/me/playlists",
    limit: PLAYLISTS_LIMIT,
    cursor,
    signal
  });
  return { items: items.map(toPlaylist), nextCursor };
};

export interface NewPlaylist {
  name: string;
  description?: string;
}

/** The description as Spotify keeps it: it does not accept line breaks. */
export const toPlaylistDescription = (text: string) => text.replace(/\s*[\r\n]+\s*/g, " ").trim();

export const createPlaylist = async ({ name, description }: NewPlaylist): Promise<Playlist> =>
  toPlaylist(
    await request<PlaylistResponse>({
      method: "POST",
      url: "/me/playlists",
      data: { name, description: toPlaylistDescription(description ?? "") || undefined }
    })
  );

export interface PlaylistDetails {
  name: string;
  /** Empty to remove it. */
  description: string;
}

/** Renames a playlist and changes its description. Only its owner may. */
export const updatePlaylist = async (
  playlistId: string,
  { name, description }: PlaylistDetails
): Promise<void> => {
  await request({
    method: "PUT",
    url: playlistUrl(playlistId),
    data: { name, description: toPlaylistDescription(description) }
  });
};

/** The tracks of a playlist, without its podcast episodes and unavailable items. */
export const getPlaylistTracks = async (
  playlistId: string,
  cursor = 0,
  signal?: AbortSignal
): Promise<ListPage<Track>> => {
  const { items, nextCursor } = await fetchPage<PlaylistItemResponse>({
    url: itemsUrl(playlistId),
    limit: PLAYLIST_ITEMS_LIMIT,
    cursor,
    signal
  });
  const tracks = items
    .map(({ item }) => item)
    .filter((item): item is TrackResponse => item?.type === "track")
    .map(toTrack);
  return { items: tracks, nextCursor };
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

export const searchTracks = async (
  query: string,
  cursor = 0,
  signal?: AbortSignal
): Promise<ListPage<Track>> => {
  const { tracks } = await request<{ tracks: Page<TrackResponse> }>({
    url: "/search",
    params: { q: query, type: "track", limit: SEARCH_LIMIT, offset: cursor },
    signal
  });
  const next = cursor + SEARCH_LIMIT;
  const hasNext = tracks.next !== null && next + SEARCH_LIMIT <= SEARCH_MAX_RESULTS;
  return { items: tracks.items.map(toTrack), nextCursor: hasNext ? next : undefined };
};
