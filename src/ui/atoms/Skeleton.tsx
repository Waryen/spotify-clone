import { ComponentProps } from "react";

import { cn } from "../cn";

export type SkeletonProps = ComponentProps<"div">;

/** A placeholder for loading content, hidden from screen readers. */
export const Skeleton = ({ className, ...props }: SkeletonProps) => (
  <div
    aria-hidden="true"
    className={cn(
      "h-4 w-full animate-pulse rounded-md bg-muted motion-reduce:animate-none",
      className
    )}
    {...props}
  />
);
