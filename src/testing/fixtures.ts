import type {
  Page,
  PlaylistItemResponse,
  PlaylistResponse,
  TokenResponse,
  TrackResponse,
  UserResponse
} from "@/services/spotify/responses";

/**
 * What Spotify answers in the end-to-end tests. Each factory returns a valid
 * response, and a test overrides only the fields it is about.
 */

// Inlined, so that showing a cover does not need the network.
const IMAGE_URL = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E";

export const createUser = (overrides: Partial<UserResponse> = {}): UserResponse => ({
  id: "user-1",
  display_name: "Ada",
  ...overrides
});

export const createPlaylistResponse = (
  overrides: Partial<PlaylistResponse> = {}
): PlaylistResponse => {
  const id = overrides.id ?? "p1";
  return {
    id,
    name: `Playlist ${id}`,
    description: `Description of ${id}`,
    collaborative: false,
    snapshot_id: "snapshot-1",
    external_urls: { spotify: `https://open.spotify.com/playlist/${id}` },
    images: [{ url: IMAGE_URL }],
    owner: createUser(),
    items: { total: 0 },
    ...overrides
  };
};

export const createTrack = (overrides: Partial<TrackResponse> = {}): TrackResponse => {
  const id = overrides.id ?? "t1";
  return {
    type: "track",
    id,
    uri: `spotify:track:${id}`,
    name: `Track ${id}`,
    duration_ms: 180_000,
    external_urls: { spotify: `https://open.spotify.com/track/${id}` },
    artists: [{ name: "Ada" }, { name: "Grace" }],
    album: { name: "Album", images: [{ url: IMAGE_URL }] },
    ...overrides
  };
};

export const createPlaylistItem = (
  item: PlaylistItemResponse["item"] = createTrack()
): PlaylistItemResponse => ({ item });

/** The last page of a list, unless `next` is given. */
export const createPage = <T>(items: T[], next: string | null = null): Page<T> => ({ items, next });

export const createToken = (overrides: Partial<TokenResponse> = {}): TokenResponse => ({
  access_token: "new-access-token",
  refresh_token: "new-refresh-token",
  expires_in: 3600,
  ...overrides
});

/** The body of an error of the API. The accounts service has its own format. */
export const createError = (status: number, message: string) => ({ error: { status, message } });

export const USER = createUser();

export const TRACKS = [
  createTrack({ id: "t1", name: "First track" }),
  createTrack({ id: "t2", name: "Second track", artists: [{ name: "Grace" }] }),
  createTrack({ id: "t3", name: "Third track", album: { name: "Another album", images: [] } })
];

export const PLAYLISTS = [
  createPlaylistResponse({ id: "p1", name: "Mix", items: { total: TRACKS.length } }),
  createPlaylistResponse({ id: "p2", name: "Focus", items: { total: TRACKS.length } })
];
