import { cn } from "../cn";

/** A placeholder for loading content, hidden from screen readers. */
export const Skeleton = ({ className }: { className: string }) => (
  <div
    aria-hidden="true"
    className={cn(
      "h-4 w-full animate-pulse rounded-md bg-muted motion-reduce:animate-none",
      className
    )}
  />
);
