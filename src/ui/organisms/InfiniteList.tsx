import { type ReactNode, useEffect, useRef } from "react";

import { Loading } from "../molecules/Loading";
import { Notice } from "../molecules/Notice";
import { RetryButton } from "../molecules/RetryButton";

type InfiniteListProps = {
  /** What the list is made of, as "your playlists", in the messages about it. */
  owner: "your" | "the";
  items: string;
  /** Nothing is loaded yet, or there is nothing to load. */
  isEmpty: boolean;
  /** Takes the place of a list that has loaded and is empty. */
  empty: ReactNode;
  /** Of the last page asked for. */
  status: "idle" | "pending" | "success" | "error";
  hasMore: boolean;
  /** Takes the place of the items that are loading. */
  skeleton: ReactNode;
  /** Called near the end of the list, and to try again. */
  onLoadMore: () => void;
  /** The list, with the items loaded so far. */
  children: ReactNode;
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
export const InfiniteList = ({
  owner,
  items,
  isEmpty,
  empty,
  status,
  hasMore,
  skeleton,
  onLoadMore,
  children
}: InfiniteListProps) => {
  const listRef = useRef<HTMLDivElement>(null);

  if (isEmpty && status === "error") {
    return (
      <Notice action={<RetryButton onClick={onLoadMore} />}>
        {`${owner === "your" ? "Your" : "The"} ${items} could not be loaded.`}
      </Notice>
    );
  }
  if (isEmpty && status !== "success") {
    return <Loading label={`Loading ${owner} ${items}`}>{skeleton}</Loading>;
  }
  if (isEmpty) return empty;

  const retry = () => {
    // The button is about to go away. From the end of the list, the keyboard leads to the new items.
    // Not in a table's header, which comes before its rows.
    const focusable = listRef.current!.querySelectorAll<HTMLElement>(
      ":is(a, button, [tabindex='0']):not(thead *)"
    );
    [...focusable].at(-1)?.focus({ preventScroll: true });
    onLoadMore();
  };

  return (
    <div className="relative flex flex-col gap-1">
      <div ref={listRef}>{children}</div>
      {status === "pending" && skeleton}
      {status === "error" && (
        <div className="py-4">
          <Notice action={<RetryButton onClick={retry} />}>
            {`More ${items} could not be loaded.`}
          </Notice>
        </div>
      )}
      {/* Removed while loading: once back, it tells again whether the end is in view. */}
      {hasMore && status === "success" && <EndOfList onReach={onLoadMore} />}
      {/* Always there before its text, or screen readers could miss it. */}
      {hasMore && (
        <p role="status" className="sr-only">
          {status === "pending" && `Loading more ${items}`}
        </p>
      )}
    </div>
  );
};
