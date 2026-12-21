import {
  defaultRangeExtractor,
  type Range,
  useVirtualizer,
  useWindowVirtualizer
} from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import {
  type DragEvent,
  type FocusEvent,
  type KeyboardEvent,
  memo,
  ReactNode,
  type Ref,
  type RefObject,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";

import { Cover } from "../atoms/Cover";
import { Skeleton } from "../atoms/Skeleton";
import { cn } from "../cn";
import { Menu } from "../molecules/Menu";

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
  /** Makes the headers of the columns sort the tracks. The table shows them in the order given. */
  sorting?: TrackTableSorting;
  /**
   * Lets the user move the tracks: by dragging a row, with Alt+↑ and Alt+↓ in a row, or with the
   * menu of a row. Screen readers are told where a track goes.
   */
  reordering?: TrackTableReordering;
};

export type TrackTableReordering = {
  /** Called when the track at index `from` is moved, to end up at index `to`. */
  onMove: (from: number, to: number) => void;
  /** The tracks cannot be moved for now. */
  disabled?: boolean;
};

/** A column the tracks can be sorted by. */
export type TrackColumn = "title" | "artist" | "album" | "duration";

export type TrackTableSorting = {
  /** The column the tracks are sorted by, or will be while it is `pending`, if any. */
  column?: TrackColumn;
  order: "asc" | "desc";
  /**
   * Not all the tracks have loaded: they are not sorted yet, and will be once they have. The headers
   * still take a sort, which the table shows as waiting.
   */
  pending?: boolean;
  /** Called when the header of a column is used. */
  onSort: (column: TrackColumn) => void;
};

type TrackAction<T extends TrackRow> = { label: string; render: (track: T) => ReactNode };

/** What can have the focus in a cell. */
const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";

/** Where the focus is in the table: a cell of a track's row. */
type FocusPosition = { index: number; cell: number };

/** Where a dragged track would be dropped: next to the row at `index`. */
type DropTarget = { index: number; edge: "before" | "after" };

/** What the menu of a row does. The same object for every row, so that they do not render again. */
type RowMoves = {
  disabled?: boolean;
  /** Moves the track at `index` by `offset` rows, from the menu opened by `trigger`. */
  moveBy: (index: number, offset: number, trigger: Element | null) => void;
  /** Gives the focus to the moved track. Returns whether a track was moved. */
  focusMoved: () => boolean;
};

const indexOfRow = (element: Element) => {
  const row = element.closest("[data-index]");
  return row ? Number(row.getAttribute("data-index")) : undefined;
};

/** Gives the focus to the control of a cell, if its row is in the DOM. Returns whether it is. */
const focusCell = (body: HTMLElement, { index, cell }: FocusPosition) => {
  const row = body.querySelector(`[data-index="${index}"]`);
  if (!row) return false;
  const element = row.children[cell];
  const control = element?.matches(FOCUSABLE) ? element : element?.querySelector(FOCUSABLE);
  if (control instanceof HTMLElement && control !== document.activeElement) control.focus();
  return true;
};

/** The index of the cell that holds `element` in its row. */
const cellOf = (element: Element | null) => {
  const cell = element?.closest("td, th");
  return cell?.parentElement ? [...cell.parentElement.children].indexOf(cell) : 0;
};

/** Formats a duration as `m:ss`. */
const formatDuration = (durationMs: number) => {
  const seconds = Math.floor(durationMs / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

type RowProps<T extends TrackRow> = {
  track: T;
  /** From 0, in the whole list. */
  index: number;
  isLast: boolean;
  action?: TrackAction<T>;
  moves?: RowMoves;
  /** Where a dragged track would be dropped, if next to this row. */
  dropEdge?: DropTarget["edge"];
  ref: Ref<HTMLTableRowElement>;
};

const RowMenu = ({
  name,
  index,
  isLast,
  moves
}: {
  name: string;
  index: number;
  isLast: boolean;
  moves: RowMoves;
}) => {
  const trigger = useRef<HTMLDivElement>(null);
  return (
    <div ref={trigger} className="flex justify-end">
      <Menu
        label={`More options for ${name}`}
        items={[
          {
            label: "Move up",
            icon: ArrowUp,
            shortcut: "Alt+ArrowUp",
            disabled: moves.disabled || index === 0,
            onSelect: () => moves.moveBy(index, -1, trigger.current)
          },
          {
            label: "Move down",
            icon: ArrowDown,
            shortcut: "Alt+ArrowDown",
            disabled: moves.disabled || isLast,
            onSelect: () => moves.moveBy(index, 1, trigger.current)
          }
        ]}
        onClose={moves.focusMoved}
      />
    </div>
  );
};

/**
 * One track. Memoized: when a page of tracks is added, or the user scrolls, those already shown keep
 * their props and do not render again.
 */
const Row = memo(function Row<T extends TrackRow>({
  track,
  index,
  isLast,
  action,
  moves,
  dropEdge,
  ref
}: RowProps<T>) {
  const isDraggable = moves !== undefined && !moves.disabled;
  return (
    <tr
      ref={ref}
      data-index={index}
      // The header is the first row.
      aria-rowindex={index + 2}
      draggable={isDraggable || undefined}
      className={cn(
        "transition-colors hover:bg-muted [&>*]:p-2",
        isDraggable && "cursor-grab active:cursor-grabbing",
        // On the cells: not every browser draws the shadow of a row.
        dropEdge === "before" && "[&>*]:shadow-[inset_0_2px_0_var(--color-primary)]",
        dropEdge === "after" && "[&>*]:shadow-[inset_0_-2px_0_var(--color-primary)]"
      )}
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
      {moves && (
        <td>
          <RowMenu name={track.name} index={index} isLast={isLast} moves={moves} />
        </td>
      )}
    </tr>
  );
}) as <T extends TrackRow>(props: RowProps<T>) => ReactNode;

const SORT_ICONS = { asc: ArrowUp, desc: ArrowDown };

/** How the tracks are sorted, or will be. */
const describeSorting = ({ column, order, pending }: TrackTableSorting) => {
  if (!column) return pending ? "A sort will apply once all tracks have loaded" : "";
  const sorted = `Sorted by ${column}${order === "desc" ? " in descending order" : ""}`;
  return pending ? `${sorted} once all tracks have loaded` : sorted;
};

type ColumnHeaderProps = {
  column: TrackColumn;
  /** The element that says how the tracks are sorted. */
  statusId: string;
  children: string;
  sorting?: TrackTableSorting;
  /** Its width. */
  className?: string;
  /** Against the end of the column, like the numbers in it. */
  alignEnd?: boolean;
};

/** The header of a column, which sorts the tracks by it when there is a `sorting`. */
const ColumnHeader = ({
  column,
  statusId,
  children,
  sorting,
  className,
  alignEnd
}: ColumnHeaderProps) => {
  const thClassName = cn(className, alignEnd && "text-right");
  if (!sorting) {
    return (
      <th scope="col" className={thClassName}>
        {children}
      </th>
    );
  }
  // Chosen, even if it still waits for the last tracks.
  const isSorted = sorting.column === column;
  const isWaiting = isSorted && sorting.pending;
  const Icon = isSorted ? SORT_ICONS[sorting.order] : ArrowUpDown;
  return (
    <th
      scope="col"
      aria-sort={
        isSorted && !isWaiting ? (sorting.order === "asc" ? "ascending" : "descending") : undefined
      }
      className={thClassName}
    >
      <button
        type="button"
        // Once sorted, `aria-sort` tells it.
        aria-describedby={sorting.pending ? statusId : undefined}
        onClick={() => sorting.onSort(column)}
        className={cn(
          "group inline-flex max-w-full cursor-pointer items-center gap-1 rounded-sm py-0.5 align-middle font-semibold outline-offset-2 outline-ring transition-colors focus-visible:outline-2 hover:text-foreground",
          isSorted && "text-foreground",
          // The text stays against the edge of the column.
          alignEnd && "flex-row-reverse"
        )}
      >
        <span className="truncate">{children}</span>
        {isWaiting ? (
          // The spinner goes around the order, in the room of the icon: the header keeps its size.
          <span aria-hidden="true" className="relative grid size-4 shrink-0 place-items-center">
            <Icon className="size-2.5" />
            <span className="absolute inset-0 animate-spin rounded-full border border-current border-t-transparent motion-reduce:animate-none" />
          </span>
        ) : (
          <Icon
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0",
              // Unsorted, it only hints at what the header can do.
              !isSorted && "opacity-40 group-hover:opacity-100 group-focus-visible:opacity-100"
            )}
          />
        )}
      </button>
    </th>
  );
};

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
export const TrackTable = <T extends TrackRow>({
  label,
  tracks,
  action,
  sorting,
  reordering
}: TrackTableProps<T>) => {
  const regionRef = useRef<HTMLDivElement>(null);
  const sortStatusId = useId();
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const scroller = useScroller(regionRef);
  const [scrollMargin, setScrollMargin] = useState(0);
  // Kept in the DOM, or the focus would be lost as the row leaves the view.
  const [focusedIndex, setFocusedIndex] = useState<number>();
  // The track that has the focus, to follow it, or the next one if it leaves the list.
  const focusedTrack = useRef<{ track: T } & FocusPosition>(undefined);
  const focusTarget = useRef<FocusPosition>(undefined);
  const previousTracks = useRef(tracks);
  // Read by screen readers once a track has moved.
  const [announcement, setAnnouncement] = useState("");
  const [dropTarget, setDropTarget] = useState<DropTarget>();
  // The dragged track, found again on drop: the list may change during the drag.
  const dragged = useRef<T>(undefined);
  // A track moved from a menu gets the focus once the menu has closed: until then, it keeps it.
  const movedFromMenu = useRef<{ track: T; cell: number }>(undefined);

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

  // A list that changes under the focus moves it with its track. If the track leaves the list, it
  // goes to the same control of the next track that stays, or of the previous one.
  useLayoutEffect(() => {
    const previous = previousTracks.current;
    previousTracks.current = tracks;
    const focused = focusedTrack.current;
    if (!focused || previous === tracks) return;
    // The same track can be listed twice: the one in place comes first.
    let index =
      tracks[focused.index] === focused.track ? focused.index : tracks.indexOf(focused.track);
    if (index === -1) {
      const remaining = new Set(tracks);
      const next = previous.slice(focused.index + 1).find((track) => remaining.has(track));
      const before = previous.slice(0, focused.index).findLast((track) => remaining.has(track));
      const target = next ?? before;
      index = target ? tracks.indexOf(target) : -1;
    }
    if (index === -1) {
      // No track is left to take it: the focus is lost.
      focusedTrack.current = undefined;
      return;
    }
    focusedTrack.current = { track: tracks[index], index, cell: focused.cell };
    // The control is still there: the row it is in now shows the track.
    if (index === focused.index) return;
    focusTarget.current = { index, cell: focused.cell };
    setFocusedIndex(index);
  }, [tracks]);

  // After every render: the row to give the focus to may have just been rendered.
  useLayoutEffect(() => {
    const target = focusTarget.current;
    if (target && focusCell(bodyRef.current!, target)) focusTarget.current = undefined;
  });

  const trackFocus = ({ target }: FocusEvent) => {
    const row = target.closest("[data-index]");
    if (!row) {
      setFocusedIndex(undefined);
      focusedTrack.current = undefined;
      return;
    }
    const index = Number(row.getAttribute("data-index"));
    const cell = [...row.children].findIndex((child) => child.contains(target));
    setFocusedIndex(index);
    focusedTrack.current = { track: tracks[index], index, cell };
  };
  const forgetFocus = ({ target, relatedTarget }: FocusEvent) => {
    // Still active: another window has the focus, and gives it back here.
    if (target === document.activeElement) return;
    if (bodyRef.current?.contains(relatedTarget)) return;
    setFocusedIndex(undefined);
    // A control removed with its row loses the focus, which goes to the next track.
    if (target.isConnected) focusedTrack.current = undefined;
  };

  const canMove = reordering !== undefined && !reordering.disabled;
  /** Moves a track, and returns it if it moved. The focus follows it from the `cell` it is in. */
  const moveTrack = (from: number, to: number, cell?: number) => {
    if (!canMove || from === to || to < 0 || to >= tracks.length) return undefined;
    const track = tracks[from];
    if (cell !== undefined) focusedTrack.current = { track, index: from, cell };
    reordering.onMove(from, to);
    setAnnouncement(`${track.name} moved to position ${to + 1} of ${tracks.length}`);
    return track;
  };
  // The menus of the rows see the latest tracks without rendering again.
  const moveTrackRef = useRef(moveTrack);
  useLayoutEffect(() => {
    moveTrackRef.current = moveTrack;
  });
  const isReorderable = reordering !== undefined;
  const isReorderingDisabled = reordering?.disabled;
  const moves = useMemo<RowMoves | undefined>(
    () =>
      isReorderable
        ? {
            disabled: isReorderingDisabled,
            moveBy: (index, offset, trigger) => {
              const track = moveTrackRef.current(index, index + offset);
              movedFromMenu.current = track && { track, cell: cellOf(trigger) };
            },
            focusMoved: () => {
              const moved = movedFromMenu.current;
              if (!moved) return false;
              movedFromMenu.current = undefined;
              // The tracks as the table last rendered them, with the move.
              const index = previousTracks.current.indexOf(moved.track);
              if (index === -1) return false;
              const position = { index, cell: moved.cell };
              focusedTrack.current = { track: moved.track, ...position };
              setFocusedIndex(index);
              if (!focusCell(bodyRef.current!, position)) focusTarget.current = position;
              return true;
            }
          }
        : undefined,
    [isReorderable, isReorderingDisabled]
  );

  // Caught on its way down: a control of the row, such as a menu's button, must not act on it too.
  const moveWithKeys = (event: KeyboardEvent) => {
    if (!reordering || !event.altKey) return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    if (!(event.target instanceof Element)) return;
    const index = indexOfRow(event.target);
    if (index === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    moveTrack(index, index + (event.key === "ArrowUp" ? -1 : 1), cellOf(event.target));
  };

  const startDrag = (event: DragEvent) => {
    const index = event.target instanceof Element ? indexOfRow(event.target) : undefined;
    if (!canMove || index === undefined) {
      event.preventDefault();
      return;
    }
    dragged.current = tracks[index];
    // Not on the table: the row may leave the DOM as the list scrolls, and the event stays on it.
    event.target.addEventListener("dragend", endDrag, { once: true });
    event.dataTransfer.effectAllowed = "move";
    // Some browsers drag nothing without data.
    event.dataTransfer.setData("text/plain", tracks[index].name);
  };
  const dragOver = (event: DragEvent) => {
    const index = event.target instanceof Element ? indexOfRow(event.target) : undefined;
    if (dragged.current === undefined || index === undefined) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const row = (event.target as Element).closest("[data-index]")!.getBoundingClientRect();
    const edge = event.clientY < row.top + row.height / 2 ? "before" : "after";
    if (dropTarget?.index !== index || dropTarget.edge !== edge) setDropTarget({ index, edge });
  };
  const endDrag = () => {
    dragged.current = undefined;
    setDropTarget(undefined);
  };
  const drop = (event: DragEvent) => {
    const from = dragged.current ? tracks.indexOf(dragged.current) : -1;
    const target = dropTarget;
    endDrag();
    if (from === -1 || !target) return;
    event.preventDefault();
    const before = target.edge === "before" ? target.index : target.index + 1;
    moveTrack(from, before > from ? before - 1 : before);
  };

  const columns = 5 + (action ? 1 : 0) + (reordering ? 1 : 0);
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
        isLast={item.index === tracks.length - 1}
        action={action}
        moves={moves}
        dropEdge={dropTarget?.index === item.index ? dropTarget.edge : undefined}
      />
    );
    end = item.end;
  }
  const listEnd = scrollMargin + virtualizer.getTotalSize();
  if (listEnd > end) rows.push(<Gap key="gap-end" height={listEnd - end} columns={columns} />);

  return (
    <div className="flex flex-col gap-2">
      {sorting && (
        // Screen readers are told when a sort is chosen, and when it applies. Always there before its
        // text, or they could miss it. Seen as long as the tracks load, even before a sort is chosen:
        // appearing then, it would push the header away from the pointer.
        <p
          id={sortStatusId}
          aria-live="polite"
          className={sorting.pending ? "text-sm text-muted-foreground" : "sr-only"}
        >
          {describeSorting(sorting)}
        </p>
      )}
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
              <ColumnHeader
                column="title"
                statusId={sortStatusId}
                sorting={sorting}
                className="w-2/5"
              >
                Title
              </ColumnHeader>
              <ColumnHeader column="artist" statusId={sortStatusId} sorting={sorting}>
                Artist
              </ColumnHeader>
              <ColumnHeader column="album" statusId={sortStatusId} sorting={sorting}>
                Album
              </ColumnHeader>
              <ColumnHeader
                column="duration"
                statusId={sortStatusId}
                sorting={sorting}
                className="w-24"
                alignEnd
              >
                Duration
              </ColumnHeader>
              {action && (
                <th scope="col" className="w-28 text-right">
                  {action.label}
                </th>
              )}
              {reordering && (
                <th scope="col" className="w-14">
                  <span className="sr-only">More options</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody
            ref={bodyRef}
            className="text-muted-foreground"
            onFocus={trackFocus}
            onBlur={forgetFocus}
            onKeyDownCapture={moveWithKeys}
            onDragStart={startDrag}
            onDragOver={dragOver}
            onDragLeave={(event) => {
              if (!bodyRef.current?.contains(event.relatedTarget as Node | null)) {
                setDropTarget(undefined);
              }
            }}
            onDrop={drop}
          >
            {rows}
          </tbody>
        </table>
      </div>
      {reordering && (
        // Not a `status`: the loading of the next tracks is the one of the page.
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      )}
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
