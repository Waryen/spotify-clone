import { ReactNode, useEffect, useRef } from "react";

import { Button } from "../atoms/Button";
import { Notice } from "./Notice";

export type InfiniteScrollProps = {
  /** The list, with the items loaded so far. */
  children: ReactNode;
  hasMore: boolean;
  isLoading: boolean;
  hasFailed: boolean;
  /** Read by screen readers while more items load. */
  loadingLabel: string;
  errorMessage: string;
  /** Shown below the list while more items load. */
  skeleton: ReactNode;
  /** Called near the end of the list, and to try again. */
  onLoadMore: () => void;
};

/** Marks the last part of the list, so that more is asked for before its very end. */
const EndOfList = ({ onReach }: { onReach: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(({ isIntersecting }) => isIntersecting)) onReach();
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [onReach]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-128 max-h-full"
    />
  );
};

/** A list that asks for more items as the user gets near its end, whatever scrolls it. */
export const InfiniteScroll = ({
  children,
  hasMore,
  isLoading,
  hasFailed,
  loadingLabel,
  errorMessage,
  skeleton,
  onLoadMore
}: InfiniteScrollProps) => {
  const listRef = useRef<HTMLDivElement>(null);

  const retry = () => {
    // The button is about to go away. From the end of the list, the keyboard leads to the new items.
    // Not in a table's header, which comes before its rows.
    const focusable = listRef.current?.querySelectorAll<HTMLElement>(
      ":is(a, button, [tabindex='0']):not(thead *)"
    );
    [...(focusable ?? [])].at(-1)?.focus({ preventScroll: true });
    onLoadMore();
  };

  return (
    <div className="relative flex flex-col gap-1">
      <div ref={listRef}>{children}</div>
      {isLoading && skeleton}
      {hasFailed && (
        <div className="py-4">
          <Notice
            action={
              <Button variant="secondary" size="sm" onClick={retry}>
                Try again
              </Button>
            }
          >
            {errorMessage}
          </Notice>
        </div>
      )}
      {/* Removed while loading: once back, it tells again whether the end is in view. */}
      {hasMore && !isLoading && !hasFailed && <EndOfList onReach={onLoadMore} />}
      {/* Always there before its text, or screen readers could miss it. */}
      {hasMore && (
        <p role="status" className="sr-only">
          {isLoading && loadingLabel}
        </p>
      )}
    </div>
  );
};
