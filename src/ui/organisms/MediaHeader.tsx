import type { ReactNode } from "react";

import { Cover } from "../atoms/Cover";
import { Skeleton } from "../atoms/Skeleton";
import { cn } from "../cn";

type MediaHeaderProps = {
  /** What it is, e.g. "Playlist". */
  kind: string;
  title: string;
  description?: string;
  /** A line of facts, e.g. the owner. */
  details: string;
  imageUrl?: string;
  /** What the user can do with it, e.g. buttons, at the end of the header. */
  actions?: ReactNode;
};

const layout = "flex flex-col gap-6 sm:flex-row sm:items-end";

/**
 * The top of the page of a playlist. The actions go below the rest when they would leave it too
 * little room.
 */
export const MediaHeader = (props: MediaHeaderProps) => (
  <header className="flex flex-wrap items-end gap-6">
    <div className={cn(layout, "min-w-0 flex-1 basis-96")}>
      <Cover imageUrl={props.imageUrl} size="lg" />
      <div className="flex min-w-0 flex-col gap-2 wrap-anywhere">
        <p className="text-sm">{props.kind}</p>
        <h1 className="text-5xl">{props.title}</h1>
        {props.description && <p className="text-muted-foreground">{props.description}</p>}
        <p className="text-sm text-muted-foreground">{props.details}</p>
      </div>
    </div>
    {props.actions && <div className="ml-auto flex flex-wrap gap-2">{props.actions}</div>}
  </header>
);

/** Takes the place of a `MediaHeader` while it is loading. */
export const MediaHeaderSkeleton = () => (
  <div className={layout}>
    <Skeleton className="size-36 shrink-0 rounded-md" />
    <div className="flex flex-1 flex-col gap-4">
      <Skeleton className="h-12 w-2/3" />
      <Skeleton className="w-1/3" />
    </div>
  </div>
);
