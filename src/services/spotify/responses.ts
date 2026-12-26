/**
 * The parts of Spotify's responses the app uses. Only the tests use them outside this folder.
 * See https://developer.spotify.com/documentation/web-api
 */

type Image = { url: string };

export interface Page<T> {
  items: T[];
  /** The URL of the next page, or null on the last one. */
  next: string | null;
}

export interface UserResponse {
  id: string;
  display_name: string | null;
}

/** The user who is logged in. Spotify does not give the picture of the others. */
export interface CurrentUserResponse extends UserResponse {
  images: Image[] | null;
}

export interface PlaylistResponse {
  id: string;
  name: string;
  /** HTML: special characters are escaped. */
  description: string | null;
  collaborative: boolean;
  external_urls: { spotify?: string };
  images: Image[] | null;
  owner: UserResponse;
  /** Omitted when the contents are not accessible. */
  items?: { total: number };
}

export interface TrackResponse {
  type: "track";
  uri: string;
  name: string;
  duration_ms: number;
  artists: { name: string }[];
  album: { name: string; images: Image[] };
}

export interface PlaylistItemResponse {
  /** Null when the item is no longer available. */
  item: TrackResponse | { type: "episode" } | null;
}

/** The version of the items of a playlist. */
export interface SnapshotResponse {
  snapshot_id: string;
}

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
}
