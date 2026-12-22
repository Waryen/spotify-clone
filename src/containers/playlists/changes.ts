import type { PlaylistTracksPage } from "@/services/spotify";
import type { PaginatedList } from "@/store/toolkit";
import type { Playlist, PlaylistDetails, Track } from "@/types/models";

/** A change the user makes to a playlist, or a playlist they create, which has no ID yet. */
export type PlaylistChange =
  | { type: "create"; playlistId?: undefined; details: PlaylistDetails }
  | { type: "edit"; playlistId: string; details: PlaylistDetails }
  /** Spotify adds a track last, and removes every occurrence of one. */
  | { type: "add" | "remove"; playlistId: string; track: Track }
  /** From a position to another, as Spotify counts them. */
  | { type: "move"; playlistId: string; track: Track; from: number; to: number };

/**
 * A change that Spotify has not confirmed yet. It is not made in the state, only shown on top of it:
 * to take it back is to forget it.
 */
export type PendingChange = PlaylistChange & {
  key: string;
  /** How many tracks it adds to the playlist. */
  count: number;
};

/** The open playlist, in its order. `null` is an item the app leaves out. */
export interface OpenPlaylist
  extends PaginatedList<Track | null>, Pick<PlaylistTracksPage, "snapshotId" | "isDenied"> {
  playlistId?: string;
  /** A page has been asked for and Spotify has not answered yet. */
  isFetching?: boolean;
}

const changeItems = ({ items, status }: OpenPlaylist, change: PlaylistChange) => {
  switch (change.type) {
    case "add": {
      // The pages still to come may hold it, or the playlist opened since.
      const isMissing = !items.some((item) => item?.uri === change.track.uri);
      return status === "success" && isMissing ? [...items, change.track] : items;
    }
    case "remove":
      return items.filter((item) => item?.uri !== change.track.uri);
    case "move":
      // The playlist has been opened again: its pages will hold the move.
      if (change.from >= items.length) return items;
      return items.toSpliced(change.from, 1).toSpliced(change.to, 0, items[change.from]);
    default:
      return items;
  }
};

/** The open playlist after a change. */
export const changeTracks = <T extends OpenPlaylist>(open: T, change: PlaylistChange): T => {
  if (open.playlistId !== change.playlistId) return open;
  const items = changeItems(open, change);
  // Spotify's offsets follow what is removed before the next page.
  const nextCursor = open.nextCursor && open.nextCursor + items.length - open.items.length;
  return { ...open, items, nextCursor };
};

/** The library after a change. */
export const changePlaylists = (playlists: Playlist[], change: PendingChange) =>
  playlists.map((playlist) => {
    if (playlist.id !== change.playlistId) return playlist;
    if (change.type === "edit") return { ...playlist, ...change.details };
    // Unknown when Spotify does not give access to the tracks.
    if (playlist.trackCount === undefined) return playlist;
    return { ...playlist, trackCount: playlist.trackCount + change.count };
  });
