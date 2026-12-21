import type { Playlist, Track, User } from "@/types/models";
import type { ListPage } from "@/types/pagination";

import { request } from "./client";
import { toPlaylist, toTrack, toUser } from "./mappers";
import { fetchPage } from "./pagination";
import type {
  Page,
  PlaylistItemResponse,
  PlaylistResponse,
  SnapshotResponse,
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

/** A page of the tracks of a playlist. */
export interface PlaylistTracksPage extends ListPage<Track> {
  /**
   * The positions in the playlist of the items of the page that are left out, in order: a change
   * made by position counts them.
   */
  hidden: number[];
  /**
   * The version of the items, given with the first page: the positions of a change are those of
   * the tracks loaded, which the library may have known in an older version.
   */
  snapshotId?: string;
}

/** The tracks of a playlist, without its podcast episodes and unavailable items. */
export const getPlaylistTracks = async (
  playlistId: string,
  cursor = 0,
  signal?: AbortSignal
): Promise<PlaylistTracksPage> => {
  const [{ items, nextCursor }, snapshot] = await Promise.all([
    fetchPage<PlaylistItemResponse>({
      url: itemsUrl(playlistId),
      limit: PLAYLIST_ITEMS_LIMIT,
      cursor,
      signal
    }),
    // Only a move needs it: the tracks are shown without it.
    cursor === 0
      ? request<SnapshotResponse>({
          url: playlistUrl(playlistId),
          params: { fields: "snapshot_id" },
          signal
        }).catch(() => undefined)
      : undefined
  ]);
  const tracks: Track[] = [];
  const hidden: number[] = [];
  items.forEach(({ item }, index) => {
    if (item?.type === "track") tracks.push(toTrack(item));
    else hidden.push(cursor + index);
  });
  return { items: tracks, nextCursor, hidden, snapshotId: snapshot?.snapshot_id };
};

// A change to the items of a playlist returns its new snapshot ID.

/** Adds tracks, at most 100, at the end of a playlist. */
export const addTracks = async (playlistId: string, uris: string[]): Promise<string> => {
  const { snapshot_id } = await request<SnapshotResponse>({
    method: "POST",
    url: itemsUrl(playlistId),
    data: { uris }
  });
  return snapshot_id;
};

/** Removes every occurrence of tracks, at most 100, from a playlist. */
export const removeTracks = async (playlistId: string, uris: string[]): Promise<string> => {
  const { snapshot_id } = await request<SnapshotResponse>({
    method: "DELETE",
    url: itemsUrl(playlistId),
    data: { items: uris.map((uri) => ({ uri })) }
  });
  return snapshot_id;
};

export interface ItemMove {
  /** The position of the item to move. */
  rangeStart: number;
  /** The position of the item it goes before, as the playlist is before the move. */
  insertBefore: number;
  /** The snapshot the positions are in: changes made since by others are kept. */
  snapshotId?: string;
}

/** Moves an item of a playlist to another position. */
export const moveItem = async (
  playlistId: string,
  { rangeStart, insertBefore, snapshotId }: ItemMove
): Promise<string> => {
  const { snapshot_id } = await request<SnapshotResponse>({
    method: "PUT",
    url: itemsUrl(playlistId),
    data: { range_start: rangeStart, insert_before: insertBefore, snapshot_id: snapshotId }
  });
  return snapshot_id;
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
