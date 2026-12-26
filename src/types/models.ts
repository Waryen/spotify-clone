/** The domain models the whole app works with. Only the services know Spotify's own responses. */

export interface User {
  id: string;
  name: string;
  imageUrl?: string;
}

export interface PlaylistDetails {
  name: string;
  description: string;
}

export interface Playlist extends PlaylistDetails {
  id: string;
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
  uri: string;
  name: string;
  artists: string[];
  album: string;
  imageUrl?: string;
  durationMs: number;
}
