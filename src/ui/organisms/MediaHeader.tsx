import type { ReactNode } from "react";

import { Cover } from "../atoms/Cover";
import { Skeleton } from "../atoms/Skeleton";

export type MediaHeaderProps = {
  /** What it is, e.g. "Playlist". */
  kind: string;
  title: string;
  description?: string;
  /** A line of facts, e.g. the owner. */
  details: string;
  imageUrl?: string;
  /** What the user can do with it, e.g. buttons, below the details. */
  actions?: ReactNode;
};

const layout = "flex flex-col gap-6 sm:flex-row sm:items-end";

/** The top of the page of a playlist. */
export const MediaHeader = ({
  kind,
  title,
  description,
  details,
  imageUrl,
  actions
}: MediaHeaderProps) => (
  <header className={layout}>
    <Cover imageUrl={imageUrl} size="lg" />
    <div className="flex min-w-0 flex-col gap-2 wrap-anywhere">
      <p className="text-sm">{kind}</p>
      <h1 className="text-5xl">{title}</h1>
      {description && <p className="text-muted-foreground">{description}</p>}
      <p className="text-sm text-muted-foreground">{details}</p>
      {actions && <div className="flex flex-wrap gap-2 pt-2">{actions}</div>}
    </div>
  </header>
);

export type MediaHeaderSkeletonProps = {
  /** Read by screen readers. */
  label: string;
};

/** Takes the place of a `MediaHeader` while it is loading. */
export const MediaHeaderSkeleton = ({ label }: MediaHeaderSkeletonProps) => (
  <div role="status" className={layout}>
    <span className="sr-only">{label}</span>
    <Skeleton className="size-36 shrink-0 rounded-md" />
    <div className="flex flex-1 flex-col gap-4">
      <Skeleton className="h-12 w-2/3" />
      <Skeleton className="w-1/3" />
    </div>
  </div>
);
