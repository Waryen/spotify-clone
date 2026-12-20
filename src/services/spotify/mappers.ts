import type { Playlist, Track, User } from "@/types/models";

import type { PlaylistResponse, TrackResponse, UserResponse } from "./responses";

export const toUser = ({ id, display_name }: UserResponse): User => ({
  id,
  name: display_name || id
});

/** Parsing runs no script and loads nothing. */
const htmlToText = (html: string) =>
  new DOMParser().parseFromString(html, "text/html").body.textContent;

export const toPlaylist = (playlist: PlaylistResponse): Playlist => ({
  id: playlist.id,
  name: playlist.name,
  description: htmlToText(playlist.description ?? ""),
  // Spotify sorts images from the largest to the smallest.
  imageUrl: playlist.images?.[0]?.url,
  url: playlist.external_urls.spotify,
  ownerId: playlist.owner.id,
  ownerName: toUser(playlist.owner).name,
  isCollaborative: playlist.collaborative,
  trackCount: playlist.items?.total
});

export const toTrack = (track: TrackResponse): Track => ({
  id: track.id ?? track.uri,
  uri: track.uri,
  name: track.name,
  artists: track.artists.map(({ name }) => name),
  album: track.album.name,
  imageUrl: track.album.images[0]?.url,
  url: track.external_urls.spotify,
  durationMs: track.duration_ms
});
