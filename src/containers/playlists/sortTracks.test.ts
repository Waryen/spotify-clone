import type { Track } from "@/types/models";

import { nextTrackSorting, sortTracks, type TrackSorting } from ".";

const track = (name: string, artists: string[], album: string, durationMs: number): Track => ({
  id: name,
  uri: `spotify:track:${name}`,
  name,
  artists,
  album,
  durationMs
});

const BRAVO = track("bravo", ["Zoe"], "Album 10", 200_000);
const ALPHA = track("Alpha", ["ada", "Zoe"], "album 2", 300_000);
const CHARLIE = track("Charlie", ["Ada"], "Zulu", 100_000);
const TRACKS = [BRAVO, ALPHA, CHARLIE];

const names = (tracks: Track[]) => tracks.map(({ name }) => name);

describe("sortTracks", () => {
  it("keeps the order of the playlist without a sort", () => {
    expect(sortTracks(TRACKS, { order: "asc" })).toBe(TRACKS);
    expect(sortTracks(TRACKS, { order: "desc" })).toBe(TRACKS);
  });

  it.each([
    ["title", ["Alpha", "bravo", "Charlie"]],
    // By their artists in turn, whatever their case.
    ["artist", ["Charlie", "Alpha", "bravo"]],
    // Numbers in a name are sorted by their value.
    ["album", ["Alpha", "bravo", "Charlie"]],
    ["duration", ["Charlie", "bravo", "Alpha"]]
  ] as const)("sorts by %s, in ascending or descending order", (sort, ascending) => {
    expect(names(sortTracks(TRACKS, { sort, order: "asc" }))).toEqual(ascending);
    expect(names(sortTracks(TRACKS, { sort, order: "desc" }))).toEqual(ascending.toReversed());
  });

  it("keeps the order of the playlist between equal tracks, in both orders", () => {
    const first = track("Same", ["Ada"], "Album", 1);
    const second = { ...first, id: "second" };
    const third = { ...first, id: "third" };
    const tracks = [first, CHARLIE, second, third];

    expect(sortTracks(tracks, { sort: "title", order: "asc" })).toEqual([
      CHARLIE,
      first,
      second,
      third
    ]);
    expect(sortTracks(tracks, { sort: "title", order: "desc" })).toEqual([
      first,
      second,
      third,
      CHARLIE
    ]);
  });

  it("does not change the tracks it is given", () => {
    const tracks = [...TRACKS];

    sortTracks(tracks, { sort: "title", order: "asc" });

    expect(tracks).toEqual(TRACKS);
  });
});

describe("nextTrackSorting", () => {
  it("sorts by a column in ascending, then descending order, then goes back to no sort", () => {
    let sorting: TrackSorting = { order: "asc" };
    const steps = Array.from({ length: 4 }, () => (sorting = nextTrackSorting(sorting, "artist")));

    expect(steps).toEqual([
      { sort: "artist", order: "asc" },
      { sort: "artist", order: "desc" },
      { order: "asc" },
      { sort: "artist", order: "asc" }
    ]);
  });

  it("sorts by another column in ascending order", () => {
    expect(nextTrackSorting({ sort: "title", order: "desc" }, "duration")).toEqual({
      sort: "duration",
      order: "asc"
    });
  });
});
