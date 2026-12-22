import type { Track } from "@/types/models";

/** What the tracks of a playlist can be sorted by. */
export const TRACK_SORTS = ["title", "artist", "album", "duration"] as const;
export type TrackSort = (typeof TRACK_SORTS)[number];

/** Without `sort`, the tracks keep the order of the playlist, whatever `order` says. */
export interface TrackSorting {
  sort?: TrackSort;
  order: "asc" | "desc";
}

/** Compares names the way people read them: whatever their case, and numbers by their value. */
const { compare } = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/** By the first name, then the next one. A list comes after its own beginning. */
const compareLists = (a: string[], b: string[]) =>
  a.map((name, i) => (i < b.length ? compare(name, b[i]) : 1)).find((result) => result !== 0) ??
  a.length - b.length;

const comparators: Record<TrackSort, (a: Track, b: Track) => number> = {
  title: (a, b) => compare(a.name, b.name),
  artist: (a, b) => compareLists(a.artists, b.artists),
  album: (a, b) => compare(a.album, b.album),
  duration: (a, b) => a.durationMs - b.durationMs
};

/** Equal tracks keep the order of the playlist, in both orders. */
export const sortTracks = (tracks: Track[], { sort, order }: TrackSorting) => {
  if (!sort) return tracks;
  const comparator = comparators[sort];
  return tracks.toSorted(order === "asc" ? comparator : (a, b) => comparator(b, a));
};

/**
 * The sorting after the user asks to sort by a column: in ascending order, then in descending
 * order, then in the order of the playlist again.
 */
export const nextTrackSorting = (current: TrackSorting, sort: TrackSort): TrackSorting => {
  if (current.sort !== sort) return { sort, order: "asc" };
  return current.order === "asc" ? { sort, order: "desc" } : { order: "asc" };
};
