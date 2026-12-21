import type { Track } from "@/types/models";

/** What the tracks of a playlist can be sorted by. */
export const TRACK_SORTS = ["title", "artist", "album", "duration"] as const;
export type TrackSort = (typeof TRACK_SORTS)[number];

export const SORT_ORDERS = ["asc", "desc"] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** Without `sort`, the tracks keep the order of the playlist, whatever `order` says. */
export interface TrackSorting {
  sort?: TrackSort;
  order: SortOrder;
}

/** Compares names the way people read them: whatever their case, and numbers by their value. */
const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

const compareLists = (a: string[], b: string[]) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const result = collator.compare(a[i], b[i]);
    if (result !== 0) return result;
  }
  return a.length - b.length;
};

const comparators: Record<TrackSort, (a: Track, b: Track) => number> = {
  title: (a, b) => collator.compare(a.name, b.name),
  // By the first artist, then the next one.
  artist: (a, b) => compareLists(a.artists, b.artists),
  album: (a, b) => collator.compare(a.album, b.album),
  duration: (a, b) => a.durationMs - b.durationMs
};

/**
 * The tracks in the order asked for, as a new list; the same one without a sort. Equal tracks keep
 * the order of the playlist, in both orders.
 */
export const sortTracks = (tracks: Track[], { sort, order }: TrackSorting): Track[] => {
  if (!sort) return tracks;
  const compare = comparators[sort];
  return tracks.toSorted(order === "asc" ? compare : (a, b) => compare(b, a));
};

/**
 * The sorting after the user asks to sort by a column: in ascending order, then in descending
 * order, then in the order of the playlist again.
 */
export const nextTrackSorting = (current: TrackSorting, sort: TrackSort): TrackSorting => {
  if (current.sort !== sort) return { sort, order: "asc" };
  return current.order === "asc" ? { sort, order: "desc" } : { order: "asc" };
};
