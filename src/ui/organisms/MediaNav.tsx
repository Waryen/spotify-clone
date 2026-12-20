import { Children, ReactNode } from "react";

import { Skeleton } from "../atoms/Skeleton";

const SKELETONS = 6;

export type MediaNavProps = {
  label: string;
  /** The `MediaLink`s. */
  children: ReactNode;
};

/** A list of links to playlists. */
export const MediaNav = ({ label, children }: MediaNavProps) => (
  <nav aria-label={label}>
    <ul className="flex flex-col gap-1">
      {Children.map(children, (link) => (
        <li>{link}</li>
      ))}
    </ul>
  </nav>
);

export type MediaNavSkeletonProps = {
  /** Read by screen readers. Without it, something else tells them about the loading. */
  label?: string;
};

/** Takes the place of a `MediaNav` while its links are loading. */
export const MediaNavSkeleton = ({ label }: MediaNavSkeletonProps) => (
  <div role={label && "status"} className="flex flex-col gap-1">
    {label && <span className="sr-only">{label}</span>}
    {Array.from({ length: SKELETONS }, (_, index) => (
      <div key={index} className="flex items-center gap-3 p-2">
        <Skeleton className="size-12 shrink-0 rounded-sm" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="w-3/4" />
          <Skeleton className="w-1/2" />
        </div>
      </div>
    ))}
  </div>
);
