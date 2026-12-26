import { ArrowDown, ArrowUp, ArrowUpDown, GripVertical } from "lucide-react";
import {
  type DragEvent,
  type FocusEvent,
  type KeyboardEvent,
  memo,
  type ReactNode,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from "react";

import { Cover } from "../atoms/Cover";
import { Skeleton } from "../atoms/Skeleton";
import { cn } from "../cn";
import { Menu } from "../molecules/Menu";
import { useRowsInView } from "./useRowsInView";

type TrackRow = {
  name: string;
  artists: string[];
  album: string;
  imageUrl?: string;
  durationMs: number;
};

type TrackAction<T> = { label: string; render: (track: T) => ReactNode };

const COLUMNS = [
  { column: "title", label: "Title", width: "w-2/5" },
  { column: "artist", label: "Artist" },
  { column: "album", label: "Album" },
  // Against the end of the column, like the numbers in it.
  { column: "duration", label: "Duration", width: "w-24", alignEnd: true }
] as const;

type TrackSorting = {
  /** The column the tracks are sorted by, or will be while it is `pending`, if any. */
  column?: (typeof COLUMNS)[number]["column"];
  order: "asc" | "desc";
  /**
   * Not all the tracks have loaded: they are not sorted yet, and will be once they have. The headers
   * still take a sort, which the table shows as waiting.
   */
  pending: boolean;
  /** Called when the header of a column is used. */
  onSort: (column: (typeof COLUMNS)[number]["column"]) => void;
};

type TrackTableProps<T extends TrackRow> = {
  /** Read by screen readers. */
  label: string;
  /** A track can be listed several times, each time as an object of its own. */
  tracks: T[];
  /**
   * A last column, with something to do with each track. Keep the same object between renders,
   * e.g. with `useMemo`: a new one renders every row again.
   */
  action?: TrackAction<T>;
  /** Makes the headers of the columns sort the tracks. The table shows them in the order given. */
  sorting?: TrackSorting;
  /**
   * Lets the user move the track at index `from`, to end up at index `to`: by dragging a row, with
   * Alt+↑ and Alt+↓ in a row, or with the menu of a row. Screen readers are told where it goes.
   */
  onMove?: (from: number, to: number) => void;
  /** The tracks cannot be moved for now. */
  isMoveDisabled?: boolean;
};

const keys = new WeakMap<TrackRow, number>();
let lastKey = 0;
/** A row belongs to a track, wherever it moves: it keeps its element, and the focus. */
const keyOf = (track: TrackRow) => {
  if (!keys.has(track)) keys.set(track, lastKey++);
  return keys.get(track);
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
  onMove?: (from: number, to: number) => void;
  canMove: boolean;
  /** Where the dragged track would be dropped, if next to this row. */
  dropEdge?: "before" | "after";
};

/** Memoized: when a page is added, or the user scrolls, the rows already shown do not render again. */
const Row = memo(function Row<T extends TrackRow>(props: RowProps<T>) {
  const { track, index, isLast, action, onMove, canMove, dropEdge } = props;
  return (
    <tr
      data-index={index}
      // The header is the first row.
      aria-rowindex={index + 2}
      draggable={canMove || undefined}
      className={cn(
        "group transition-colors hover:bg-muted [&>*]:p-2",
        canMove && "cursor-grab active:cursor-grabbing",
        // On the cells: not every browser draws the shadow of a row.
        dropEdge === "before" && "[&>*]:shadow-[inset_0_2px_0_var(--color-primary)]",
        dropEdge === "after" && "[&>*]:shadow-[inset_0_-2px_0_var(--color-primary)]"
      )}
    >
      <td className="text-center tabular-nums">
        <div className="relative">
          {/* Only transparent below the handle: screen readers still read it. */}
          <span className={cn(canMove && "group-hover:opacity-0")}>{index + 1}</span>
          {canMove && (
            <GripVertical
              aria-hidden="true"
              className="absolute inset-0 m-auto size-4 opacity-0 group-hover:opacity-100"
            />
          )}
        </div>
      </td>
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
      {onMove && (
        <td>
          <div className="flex justify-end">
            <Menu
              label={`More options for ${track.name}`}
              items={[
                {
                  label: "Move up",
                  icon: ArrowUp,
                  shortcut: "Alt+ArrowUp",
                  disabled: !canMove || index === 0,
                  onSelect: () => onMove(index, index - 1)
                },
                {
                  label: "Move down",
                  icon: ArrowDown,
                  shortcut: "Alt+ArrowDown",
                  disabled: !canMove || isLast,
                  onSelect: () => onMove(index, index + 1)
                }
              ]}
            />
          </div>
        </td>
      )}
    </tr>
  );
}) as <T extends TrackRow>(props: RowProps<T>) => ReactNode;

/** How the tracks are sorted, or will be. */
const describeSorting = ({ column, order, pending }: TrackSorting) => {
  if (!column) return pending ? "A sort will apply once all tracks have loaded" : "";
  const sorted = `Sorted by ${column}${order === "desc" ? " in descending order" : ""}`;
  return pending ? `${sorted} once all tracks have loaded` : sorted;
};

type SortButtonProps = TrackSorting & {
  children: string;
  /** The column the tracks are sorted by is this one, even if it still waits for the last tracks. */
  isSorted: boolean;
  alignEnd: boolean;
  /** The element that says how the tracks are sorted. */
  statusId: string;
  onClick: () => void;
};

const SortButton = (props: SortButtonProps) => {
  const { children, isSorted, order, pending, alignEnd, statusId, onClick } = props;
  const Icon = !isSorted ? ArrowUpDown : order === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      // Once sorted, `aria-sort` tells it.
      aria-describedby={pending ? statusId : undefined}
      onClick={onClick}
      className={cn(
        "group inline-flex max-w-full cursor-pointer items-center gap-1 rounded-sm py-0.5 align-middle font-semibold outline-offset-2 outline-ring transition-colors focus-visible:outline-2 hover:text-foreground",
        isSorted && "text-foreground",
        // The text stays against the edge of the column.
        alignEnd && "flex-row-reverse"
      )}
    >
      <span className="truncate">{children}</span>
      <span aria-hidden="true" className="relative grid size-4 shrink-0 place-items-center">
        <Icon
          className={cn(
            "size-4",
            // Unsorted, it only hints at what the header can do.
            !isSorted && "opacity-40 group-hover:opacity-100 group-focus-visible:opacity-100",
            isSorted && pending && "size-2.5"
          )}
        />
        {isSorted && pending && (
          <span className="absolute inset-0 animate-spin rounded-full border border-current border-t-transparent motion-reduce:animate-none" />
        )}
      </span>
    </button>
  );
};

/** Takes the place of rows that are not in the DOM, so that the table keeps its height. */
const Gap = ({ height }: { height: number }) => (
  <tr aria-hidden="true" style={{ height }}>
    <td />
  </tr>
);

const rowOf = (target: EventTarget) =>
  (target as Element).closest<HTMLElement>("tbody > [data-index]");
const indexOf = (row: HTMLElement) => Number(row.dataset.index);

/**
 * A list of tracks, in the given order. On small screens it scrolls sideways. Only the rows near the
 * view are in the DOM, whatever scrolls the page; screen readers are still told how many there are.
 */
export const TrackTable = <T extends TrackRow>({
  label,
  tracks,
  action,
  sorting,
  onMove,
  isMoveDisabled = false
}: TrackTableProps<T>) => {
  const sortStatusId = useId();
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const { first, last, rowHeight } = useRowsInView(bodyRef, tracks.length);
  /** The track that has the focus, in one of its cells. It must take it back when `isLost`. */
  const [focused, setFocused] = useState<{ track: T; cell: number; isLost?: boolean }>();
  const [dragged, setDragged] = useState<T>();
  /** The row the dragged track would be dropped next to. */
  const [dropTarget, setDropTarget] = useState<{ index: number; edge: "before" | "after" }>();
  /** Read by screen readers once a track has moved. */
  const [announcement, setAnnouncement] = useState("");
  const canMove = onMove !== undefined && !isMoveDisabled;

  // What the table shows, for the rows to use without rendering again.
  const shown = useRef({ tracks, onMove });
  const move = useCallback((from: number, to: number) => {
    const { tracks, onMove } = shown.current;
    if (from === to || to < 0 || to >= tracks.length) return;
    onMove?.(from, to);
    setAnnouncement(`${tracks[from].name} moved to position ${to + 1} of ${tracks.length}`);
  }, []);

  useLayoutEffect(() => {
    const previous = shown.current.tracks;
    shown.current = { tracks, onMove };
    if (!focused || previous === tracks) return;
    // If the track that has the focus leaves the list, the focus goes to the same control of the next
    // one that stays, or of the previous one. If it moves, it has to stay in view.
    const index = previous.indexOf(focused.track);
    if (tracks[index] === focused.track) return;
    const isListed = (track: T) => tracks.includes(track);
    const track =
      previous.slice(index).find(isListed) ?? previous.slice(0, index).findLast(isListed);
    setFocused(track && { track, cell: focused.cell, isLost: true });
  }, [tracks, onMove, focused]);

  useLayoutEffect(() => {
    if (!focused?.isLost) return;
    const row = bodyRef.current!.querySelector(`[data-index="${tracks.indexOf(focused.track)}"]`);
    const control = row?.children[focused.cell].querySelector<HTMLElement>("a, button");
    control?.focus();
    control?.scrollIntoView({ block: "nearest" });
  }, [focused, tracks]);

  const trackFocus = ({ target }: FocusEvent) => {
    const row = rowOf(target);
    if (!row) return;
    const cell = [...row.children].findIndex((child) => child.contains(target));
    setFocused({ track: tracks[indexOf(row)], cell });
  };
  const forgetFocus = ({ target }: FocusEvent) => {
    // Still active: another window has the focus, and gives it back here.
    if (target !== document.activeElement) setFocused(undefined);
  };

  // Caught on its way down: a control of the row, such as a menu's button, must not act on it too.
  const moveWithKeys = (event: KeyboardEvent) => {
    const row = rowOf(event.target);
    const offset = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!onMove || !row || !event.altKey || !offset) return;
    event.preventDefault();
    event.stopPropagation();
    if (canMove) move(indexOf(row), indexOf(row) + offset);
  };

  const startDrag = (event: DragEvent) => {
    const row = rowOf(event.target);
    if (!canMove || !row) return event.preventDefault();
    const track = tracks[indexOf(row)];
    setDragged(track);
    event.dataTransfer.effectAllowed = "move";
    // Some browsers drag nothing without data.
    event.dataTransfer.setData("text/plain", track.name);
  };
  const dragOver = (event: DragEvent) => {
    const row = rowOf(event.target);
    if (!dragged || !row) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const { top, height } = row.getBoundingClientRect();
    const edge = event.clientY < top + height / 2 ? "before" : "after";
    setDropTarget({ index: indexOf(row), edge });
  };
  const endDrag = () => {
    setDragged(undefined);
    setDropTarget(undefined);
  };
  const drop = (event: DragEvent) => {
    endDrag();
    // The list may have changed during the drag.
    const from = dragged ? tracks.indexOf(dragged) : -1;
    if (from === -1 || !dropTarget) return;
    event.preventDefault();
    const before = dropTarget.index + (dropTarget.edge === "after" ? 1 : 0);
    if (canMove) move(from, before > from ? before - 1 : before);
  };

  // The focused and the dragged rows stay in the DOM, or the focus and the drag would be lost.
  const inUse = [focused?.track, dragged].map((track) => (track ? tracks.indexOf(track) : -1));
  const inView = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const indexes = [...new Set([...inView, ...inUse])]
    .filter((index) => index >= 0 && index < tracks.length)
    .sort((a, b) => a - b);
  const rows = indexes.flatMap((index, i) => {
    const missing = index - (indexes[i - 1] ?? -1) - 1;
    return [
      missing > 0 && <Gap key={`gap-${i}`} height={missing * rowHeight} />,
      <Row
        key={keyOf(tracks[index])}
        track={tracks[index]}
        index={index}
        isLast={index === tracks.length - 1}
        action={action}
        onMove={onMove && move}
        canMove={canMove}
        dropEdge={dropTarget?.index === index ? dropTarget.edge : undefined}
      />
    ];
  });
  const missingAtEnd = tracks.length - 1 - (indexes.at(-1) ?? -1);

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
              {COLUMNS.map(({ column, label, ...style }) => {
                const isSorted = sorting?.column === column;
                const alignEnd = "alignEnd" in style;
                const ariaSort = sorting?.order === "asc" ? "ascending" : "descending";
                return (
                  <th
                    key={column}
                    scope="col"
                    aria-sort={isSorted && !sorting.pending ? ariaSort : undefined}
                    className={cn("width" in style && style.width, alignEnd && "text-right")}
                  >
                    {sorting ? (
                      <SortButton
                        {...sorting}
                        isSorted={isSorted}
                        alignEnd={alignEnd}
                        statusId={sortStatusId}
                        onClick={() => sorting.onSort(column)}
                      >
                        {label}
                      </SortButton>
                    ) : (
                      label
                    )}
                  </th>
                );
              })}
              {action && (
                <th scope="col" className="w-28 text-right">
                  {action.label}
                </th>
              )}
              {onMove && (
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
            onDragLeave={({ currentTarget, relatedTarget }) => {
              if (!currentTarget.contains(relatedTarget as Node | null)) setDropTarget(undefined);
            }}
            onDrop={drop}
            onDragEnd={endDrag}
          >
            {rows}
            {missingAtEnd > 0 && <Gap height={missingAtEnd * rowHeight} />}
          </tbody>
        </table>
      </div>
      {onMove && (
        // Not a `status`: the loading of the next tracks is the one of the page.
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      )}
    </div>
  );
};

/** Takes the place of a `TrackTable` while its tracks are loading. */
export const TrackTableSkeleton = () => (
  <div className="flex flex-col">
    {Array.from({ length: 8 }, (_, index) => (
      <div key={index} className="flex items-center gap-3 p-2">
        <Skeleton className="size-10 shrink-0 rounded-sm" />
        <Skeleton className="w-1/3" />
        <Skeleton className="ml-auto w-12" />
      </div>
    ))}
  </div>
);
