import { type RefObject, useEffect, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";

/** The height of a row with its cover, until one is measured. */
const ROW_HEIGHT = 56;
/** Rows kept on each side of the view, so that scrolling and Tab rarely reach a missing one. */
const OVERSCAN = 10;

const measure = (body: HTMLElement, count: number) => {
  const { top } = body.getBoundingClientRect();
  // Not the first one, which is taller: it has half of the border of the header.
  const row = [...body.querySelectorAll("[data-index]")].at(-1);
  const rowHeight = row?.getBoundingClientRect().height || ROW_HEIGHT;
  const rowAt = (y: number) => Math.min(Math.max(Math.floor((y - top) / rowHeight), 0), count - 1);
  return {
    first: Math.max(rowAt(0) - OVERSCAN, 0),
    last: Math.min(rowAt(window.innerHeight) + OVERSCAN, count - 1),
    rowHeight
  };
};

/**
 * The indexes of the first and last rows to have in the DOM: those near the view, whatever scrolls
 * the page. The rows of `bodyRef` all have the same height, and a `data-index`.
 */
export const useRowsInView = (bodyRef: RefObject<HTMLElement | null>, count: number) => {
  const [rows, setRows] = useState({ first: 0, last: OVERSCAN, rowHeight: ROW_HEIGHT });

  const update = () => {
    const next = measure(bodyRef.current!, count);
    setRows((rows) =>
      rows.first === next.first && rows.last === next.last && rows.rowHeight === next.rowHeight
        ? rows
        : next
    );
  };
  // After every render: what comes before the table may have changed.
  useLayoutEffect(update);

  useEffect(() => {
    // Before the next paint, or a fast scroll would show missing rows.
    const updateNow = () => flushSync(update);
    // Scrolling does not bubble, but can be caught on its way down.
    window.addEventListener("scroll", updateNow, { capture: true, passive: true });
    window.addEventListener("resize", updateNow);
    return () => {
      window.removeEventListener("scroll", updateNow, { capture: true });
      window.removeEventListener("resize", updateNow);
    };
  });

  return rows;
};
