import { ReactNode } from "react";

import { Cover } from "../atoms/Cover";
import { Skeleton } from "../atoms/Skeleton";

const SKELETONS = 8;

export type TrackRow = {
  name: string;
  artists: string[];
  album: string;
  imageUrl?: string;
  durationMs: number;
};

export type TrackTableProps<T extends TrackRow> = {
  /** Read by screen readers. */
  label: string;
  tracks: T[];
  /** A last column, with something to do with each track. */
  action?: { label: string; render: (track: T) => ReactNode };
};

/** Formats a duration as `m:ss`. */
const formatDuration = (durationMs: number) => {
  const seconds = Math.floor(durationMs / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** A list of tracks, in the given order. On small screens it scrolls sideways. */
export const TrackTable = <T extends TrackRow>({ label, tracks, action }: TrackTableProps<T>) => (
  <div
    role="region"
    aria-label={label}
    // Not every browser lets the keyboard scroll an element that cannot be focused.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    tabIndex={0}
    className="overflow-x-auto rounded-sm -outline-offset-2 outline-ring focus-visible:outline-2"
  >
    <table aria-label={label} className="w-full min-w-160 table-fixed text-left text-sm">
      <thead className="border-b border-border text-muted-foreground [&_th]:p-2 [&_th]:font-semibold">
        <tr>
          <th scope="col" className="w-14 text-center">
            #
          </th>
          <th scope="col" className="w-2/5">
            Title
          </th>
          <th scope="col">Artist</th>
          <th scope="col">Album</th>
          <th scope="col" className="w-24 text-right">
            Duration
          </th>
          {action && (
            <th scope="col" className="w-28 text-right">
              {action.label}
            </th>
          )}
        </tr>
      </thead>
      <tbody className="text-muted-foreground">
        {tracks.map((track, index) => (
          // A playlist can contain the same track several times, so only the position is unique.
          <tr key={index} className="transition-colors hover:bg-muted [&>*]:p-2">
            <td className="text-center tabular-nums">{index + 1}</td>
            <th scope="row" className="font-semibold text-foreground">
              <div className="flex items-center gap-3">
                <Cover imageUrl={track.imageUrl} size="sm" />
                <span className="truncate">{track.name}</span>
              </div>
            </th>
            <td className="truncate">{track.artists.join(", ")}</td>
            <td className="truncate">{track.album}</td>
            <td className="text-right tabular-nums">{formatDuration(track.durationMs)}</td>
            {action && <td className="text-right">{action.render(track)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export type TrackTableSkeletonProps = {
  /** Read by screen readers. Without it, something else tells them about the loading. */
  label?: string;
};

/** Takes the place of a `TrackTable` while its tracks are loading. */
export const TrackTableSkeleton = ({ label }: TrackTableSkeletonProps) => (
  <div role={label && "status"} className="flex flex-col">
    {label && <span className="sr-only">{label}</span>}
    {Array.from({ length: SKELETONS }, (_, index) => (
      <div key={index} className="flex items-center gap-3 p-2">
        <Skeleton className="size-10 shrink-0 rounded-sm" />
        <Skeleton className="w-1/3" />
        <Skeleton className="ml-auto w-12" />
      </div>
    ))}
  </div>
);
