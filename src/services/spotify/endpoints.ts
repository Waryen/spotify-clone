import type { Playlist, PlaylistDetails, Track, User } from "@/types/models";
import type { ListPage } from "@/types/requests";

import { request } from "./client";
import { SpotifyError } from "./errors";
import type {
  CurrentUserResponse,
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

/** Parsing runs no script and loads nothing. */
const htmlToText = (html: string) =>
  new DOMParser().parseFromString(html, "text/html").body.textContent;

/** Not every user has a name to display. */
const toUserName = ({ id, display_name }: UserResponse) => display_name || id;

const toPlaylist = ({ owner, ...playlist }: PlaylistResponse): Playlist => ({
  id: playlist.id,
  name: playlist.name,
  description: htmlToText(playlist.description ?? ""),
  // Spotify sorts images from the largest to the smallest.
  imageUrl: playlist.images?.[0]?.url,
  url: playlist.external_urls.spotify,
  ownerId: owner.id,
  ownerName: toUserName(owner),
  isCollaborative: playlist.collaborative,
  trackCount: playlist.items?.total
});

const toTrack = ({ uri, name, artists, album, duration_ms }: TrackResponse): Track => ({
  uri,
  name,
  artists: artists.map((artist) => artist.name),
  album: album.name,
  imageUrl: album.images[0]?.url,
  durationMs: duration_ms
});

const playlistUrl = (playlistId: string) => `/playlists/${encodeURIComponent(playlistId)}`;

export const getCurrentUser = async (): Promise<User> => {
  const user = await request<CurrentUserResponse>({ url: "/me" });
  return { id: user.id, name: toUserName(user), imageUrl: user.images?.[0]?.url };
};

// Each list is returned one page at a time: pass the `nextCursor` of a page to get the next one. The
// cursor is Spotify's offset.

const getPage = async <T>(url: string, limit: number, offset: number, signal: AbortSignal) => {
  const params = { limit, offset };
  const { items, next } = await request<Page<T>>({ url, params, signal });
  return { items, nextCursor: next ? offset + limit : undefined };
};

/** The playlists the current user owns or follows. */
export const getPlaylists = async (
  cursor: number,
  signal: AbortSignal
): Promise<ListPage<Playlist>> => {
  const page = await getPage<PlaylistResponse>("/me/playlists", PLAYLISTS_LIMIT, cursor, signal);
  return { ...page, items: page.items.map(toPlaylist) };
};

/**
 * A page of a playlist. A podcast episode or an unavailable item, which the app leaves out, is
 * `null`: a change made by position counts it.
 */
export interface PlaylistTracksPage extends ListPage<Track | null> {
  /** The version of the playlist its positions are in, given with the first page. */
  snapshotId?: string;
  /** Spotify does not give the tracks of some followed playlists: trying again is of no use. */
  isDenied?: boolean;
}

export const getPlaylistTracks = async (
  playlistId: string,
  cursor: number,
  signal: AbortSignal
): Promise<PlaylistTracksPage> => {
  const url = playlistUrl(playlistId);
  // Only a move needs the version: the tracks are shown without it.
  const snapshot =
    cursor === 0
      ? request<SnapshotResponse>({ url, params: { fields: "snapshot_id" }, signal }).catch(
          () => undefined
        )
      : undefined;
  try {
    const page = await getPage<PlaylistItemResponse>(
      `${url}/items`,
      PLAYLIST_ITEMS_LIMIT,
      cursor,
      signal
    );
    const items = page.items.map(({ item }) => (item?.type === "track" ? toTrack(item) : null));
    return { ...page, items, snapshotId: (await snapshot)?.snapshot_id };
  } catch (error) {
    if (cursor === 0 && error instanceof SpotifyError && error.status === 403) {
      return { items: [], isDenied: true };
    }
    throw error;
  }
};

export const searchTracks = async (
  query: string,
  cursor: number,
  signal: AbortSignal
): Promise<ListPage<Track>> => {
  const params = { q: query, type: "track", limit: SEARCH_LIMIT, offset: cursor };
  const { tracks } = await request<{ tracks: Page<TrackResponse> }>({
    url: "/search",
    params,
    signal
  });
  const next = cursor + SEARCH_LIMIT;
  const hasNext = tracks.next !== null && next < SEARCH_MAX_RESULTS;
  return { items: tracks.items.map(toTrack), nextCursor: hasNext ? next : undefined };
};

export const createPlaylist = async ({ name, description }: PlaylistDetails) =>
  toPlaylist(
    await request<PlaylistResponse>({
      method: "POST",
      url: "/me/playlists",
      data: { name, description: description || undefined }
    })
  );

/** Renames a playlist and changes its description. Only its owner may. */
export const updatePlaylist = (playlistId: string, data: PlaylistDetails) =>
  request<void>({ method: "PUT", url: playlistUrl(playlistId), data });

/** Returns the new version of the playlist. */
const changeItems = async (method: string, playlistId: string, data: object) => {
  const url = `${playlistUrl(playlistId)}/items`;
  return (await request<SnapshotResponse>({ method, url, data })).snapshot_id;
};

/** Adds a track at the end of a playlist. */
export const addTrack = (playlistId: string, uri: string) =>
  changeItems("POST", playlistId, { uris: [uri] });

/** Removes every occurrence of a track from a playlist. */
export const removeTrack = (playlistId: string, uri: string) =>
  changeItems("DELETE", playlistId, { items: [{ uri }] });

/** Moves an item to another position, both in the version `snapshotId` of the playlist. */
export const moveTrack = (playlistId: string, from: number, to: number, snapshotId?: string) =>
  changeItems("PUT", playlistId, {
    range_start: from,
    insert_before: to > from ? to + 1 : to,
    snapshot_id: snapshotId
  });
