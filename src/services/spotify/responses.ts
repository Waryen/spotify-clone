/**
 * The parts of Spotify's responses the app uses. Only the test fixtures use them
 * outside this folder.
 * See https://developer.spotify.com/documentation/web-api
 */

type Image = { url: string };
type ExternalUrls = { spotify?: string };

export interface Page<T> {
  items: T[];
  /** The URL of the next page, or null on the last one. */
  next: string | null;
}

export interface UserResponse {
  id: string;
  display_name: string | null;
}

export interface PlaylistResponse {
  id: string;
  name: string;
  /** HTML: special characters are escaped. */
  description: string | null;
  collaborative: boolean;
  /** The version of its items. */
  snapshot_id: string;
  external_urls: ExternalUrls;
  images: Image[] | null;
  owner: UserResponse;
  /** Omitted when the contents are not accessible. */
  items?: { total: number };
}

export interface TrackResponse {
  type: "track";
  /** Null for local files. */
  id: string | null;
  uri: string;
  name: string;
  duration_ms: number;
  external_urls: ExternalUrls;
  artists: { name: string }[];
  album: { name: string; images: Image[] };
}

export interface PlaylistItemResponse {
  /** Null when the item is no longer available. */
  item: TrackResponse | { type: "episode" } | null;
}

/** What a change to the items of a playlist returns. */
export interface SnapshotResponse {
  snapshot_id: string;
}

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  /** A refresh does not always return a new one. */
  refresh_token?: string;
}
