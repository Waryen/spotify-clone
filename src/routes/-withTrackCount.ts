/** Adds the track count of a playlist to a text, when it is known. */
export const withTrackCount = (text: string, count?: number) =>
  count === undefined ? text : `${text} · ${count} ${count === 1 ? "track" : "tracks"}`;
