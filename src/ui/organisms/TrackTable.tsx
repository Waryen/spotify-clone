import {
  defaultRangeExtractor,
  type Range,
  useVirtualizer,
  useWindowVirtualizer
} from "@tanstack/react-virtual";
import {
  type FocusEvent,
  memo,
  ReactNode,
  type Ref,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState
} from "react";

import { Cover } from "../atoms/Cover";
import { Skeleton } from "../atoms/Skeleton";

const SKELETONS = 8;
/** The height of a row with its cover, until it is measured. */
const ROW_HEIGHT = 56;
/**
 * Rows kept on each side of the view, so that scrolling and Tab rarely reach a missing one. A row
 * kept only for its focus has no neighbours in the DOM: Tab from it goes to the rows in view.
 */
const OVERSCAN = 10;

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
  /**
   * A last column, with something to do with each track. Keep the same object between renders,
   * e.g. with `useMemo`: a new one renders every row again. Make a new one only when what `render`
   * shows changes, or the rows keep showing the old one.
   */
  action?: TrackAction<T>;
};

type TrackAction<T extends TrackRow> = { label: string; render: (track: T) => ReactNode };

/** Formats a duration as `m:ss`. */
const formatDuration = (durationMs: number) => {
  const seconds = Math.floor(durationMs / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

type RowProps<T extends TrackRow> = {
  track: T;
  /** From 0, in the whole list. */
  index: number;
  action?: TrackAction<T>;
  ref: Ref<HTMLTableRowElement>;
};

/**
 * One track. Memoized: when a page of tracks is added, or the user scrolls, those already shown keep
 * their props and do not render again.
 */
const Row = memo(function Row<T extends TrackRow>({ track, index, action, ref }: RowProps<T>) {
  return (
    <tr
      ref={ref}
      data-index={index}
      // The header is the first row.
      aria-rowindex={index + 2}
      className="transition-colors hover:bg-muted [&>*]:p-2"
    >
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
  );
}) as <T extends TrackRow>(props: RowProps<T>) => ReactNode;

/** Takes the place of rows that are not in the DOM, so that the table keeps its height. */
const Gap = ({ height, columns }: { height: number; columns: number }) => (
  <tr aria-hidden="true">
    <td colSpan={columns} className="p-0" style={{ height }} />
  </tr>
);

type Scroller = Element | Window;

const canScroll = (element: Element) =>
  /auto|scroll|overlay/.test(getComputedStyle(element).overflowY);

/** The closest ancestor of `element` that scrolls it vertically, or else the window. */
const findScroller = (element: Element): Scroller => {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (canScroll(parent) && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return window;
};

/**
 * What scrolls the element vertically. Before its rows overflow anything, it is the window: the rows
 * are still placed against the view, until the first scroll tells which element it is. It can change with the size of the screen or of the content,
 * so it is also whatever the user scrolls last, if it contains the element.
 */
const useScroller = (ref: RefObject<HTMLElement | null>) => {
  const [scroller, setScroller] = useState<Scroller | null>(null);

  useLayoutEffect(() => {
    const element = ref.current!;
    const find = () => setScroller(findScroller(element));
    const follow = ({ target }: Event) => {
      if (target === window || target === document) setScroller(window);
      // The element itself only scrolls sideways.
      else if (target instanceof Element && target !== element && target.contains(element)) {
        if (canScroll(target)) setScroller(target);
      }
    };
    find();
    window.addEventListener("resize", find);
    // Scrolling does not bubble, but can be caught on its way down.
    window.addEventListener("scroll", follow, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", find);
      window.removeEventListener("scroll", follow, { capture: true });
    };
  }, [ref]);

  return scroller;
};

/** Where `element` starts in what `scroller` scrolls. */
const offsetIn = (element: Element, scroller: Scroller) => {
  const { top } = element.getBoundingClientRect();
  if (!(scroller instanceof Element)) return Math.round(top + window.scrollY);
  const content = scroller.getBoundingClientRect().top + scroller.clientTop;
  return Math.round(top - content + scroller.scrollTop);
};

/**
 * A list of tracks, in the given order. On small screens it scrolls sideways. Only the rows near the
 * view are in the DOM, whatever scrolls the page; screen readers are still told how many there are.
 */
export const TrackTable = <T extends TrackRow>({ label, tracks, action }: TrackTableProps<T>) => {
  const regionRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const scroller = useScroller(regionRef);
  const [scrollMargin, setScrollMargin] = useState(0);
  // Kept in the DOM, or the focus would be lost as the row leaves the view.
  const [focusedIndex, setFocusedIndex] = useState<number>();

  const rangeExtractor = useCallback(
    (range: Range) => {
      const indexes = defaultRangeExtractor(range);
      if (focusedIndex === undefined || focusedIndex >= range.count) return indexes;
      return [...new Set([...indexes, focusedIndex])].sort((a, b) => a - b);
    },
    [focusedIndex]
  );
  const options = {
    count: tracks.length,
    estimateSize: () => ROW_HEIGHT,
    overscan: OVERSCAN,
    scrollMargin,
    rangeExtractor
  };
  // Its functions change nothing it returns, and the rows are memoized by hand.
  // eslint-disable-next-line react-hooks/incompatible-library
  const inElement = useVirtualizer({
    ...options,
    enabled: scroller instanceof Element,
    getScrollElement: () => (scroller instanceof Element ? scroller : null)
  });
  const inWindow = useWindowVirtualizer({ ...options, enabled: scroller === window });
  const virtualizer = scroller === window ? inWindow : inElement;

  // After every render: what comes before the table may have changed. Rounded, so it settles at once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (scroller) setScrollMargin(offsetIn(bodyRef.current!, scroller));
  });

  const trackFocus = ({ target }: FocusEvent) => {
    const index = target.closest("[data-index]")?.getAttribute("data-index");
    setFocusedIndex(index == null ? undefined : Number(index));
  };
  const forgetFocus = ({ target, relatedTarget }: FocusEvent) => {
    // Still active: another window has the focus, and gives it back here.
    if (target === document.activeElement) return;
    if (!bodyRef.current?.contains(relatedTarget)) setFocusedIndex(undefined);
  };

  const columns = action ? 6 : 5;
  const rows: ReactNode[] = [];
  let end = scrollMargin;
  for (const item of virtualizer.getVirtualItems()) {
    if (item.start > end) {
      rows.push(<Gap key={`gap-${item.index}`} height={item.start - end} columns={columns} />);
    }
    rows.push(
      // A playlist can contain the same track several times, so only the position is unique.
      <Row
        key={item.index}
        ref={virtualizer.measureElement}
        track={tracks[item.index]}
        index={item.index}
        action={action}
      />
    );
    end = item.end;
  }
  const listEnd = scrollMargin + virtualizer.getTotalSize();
  if (listEnd > end) rows.push(<Gap key="gap-end" height={listEnd - end} columns={columns} />);

  return (
    <div
      ref={regionRef}
      role="region"
      aria-label={label}
      // Not every browser lets the keyboard scroll an element that cannot be focused.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className="overflow-x-auto rounded-sm -outline-offset-2 outline-ring focus-visible:outline-2"
    >
      <table
        aria-label={label}
        // With the header.
        aria-rowcount={tracks.length + 1}
        className="w-full min-w-160 table-fixed text-left text-sm"
      >
        <thead className="border-b border-border text-muted-foreground [&_th]:p-2 [&_th]:font-semibold">
          <tr aria-rowindex={1}>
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
        <tbody
          ref={bodyRef}
          className="text-muted-foreground"
          onFocus={trackFocus}
          onBlur={forgetFocus}
        >
          {rows}
        </tbody>
      </table>
    </div>
  );
};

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
