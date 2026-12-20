/** The domain models the whole app works with. Only the services know Spotify's own responses. */

export interface User {
  id: string;
  name: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  /** The page of the playlist on Spotify. */
  url?: string;
  ownerId: string;
  ownerName: string;
  isCollaborative: boolean;
  /** Unknown when Spotify does not give access to the tracks. */
  trackCount?: number;
}

export interface Track {
  /** The Spotify ID, or the URI for a local file, which has no ID. */
  id: string;
  uri: string;
  name: string;
  artists: string[];
  album: string;
  imageUrl?: string;
  /** The page of the track on Spotify. Local files have none. */
  url?: string;
  durationMs: number;
}
