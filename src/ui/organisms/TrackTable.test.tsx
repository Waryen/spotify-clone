import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TrackTable, type TrackTableProps } from "..";

const track = {
  id: "t1",
  name: "Song",
  artists: ["Ada", "Grace"],
  album: "Album",
  durationMs: 185_999
};

describe("TrackTable", () => {
  it("describes each track, even one that is listed twice", () => {
    render(<TrackTable label="Tracks of Mix" tracks={[track, track]} />);

    const [header, ...rows] = within(
      screen.getByRole("table", { name: "Tracks of Mix" })
    ).getAllByRole("row");
    expect(header).toHaveTextContent("#TitleArtistAlbumDuration");
    expect(rows.map(({ textContent }) => textContent)).toEqual([
      "1SongAda, GraceAlbum3:05",
      "2SongAda, GraceAlbum3:05"
    ]);
    expect(screen.getAllByRole("rowheader", { name: "Song" })).toHaveLength(2);
  });

  it("can be scrolled sideways with the keyboard", async () => {
    render(<TrackTable label="Tracks of Mix" tracks={[track]} />);

    await userEvent.tab();

    expect(screen.getByRole("region", { name: "Tracks of Mix" })).toHaveFocus();
  });

  it.each([
    [0, "0:00"],
    [59_999, "0:59"],
    [60_000, "1:00"],
    [4_530_000, "75:30"]
  ])("shows %i ms as %s", (durationMs, duration) => {
    render(<TrackTable label="Tracks" tracks={[{ ...track, durationMs }]} />);

    expect(screen.getByRole("cell", { name: duration })).toBeInTheDocument();
  });

  it("has a column for an action on each track", () => {
    render(
      <TrackTable
        label="Tracks"
        tracks={[track]}
        action={{ label: "Remove", render: ({ name }) => <button>Remove {name}</button> }}
      />
    );

    expect(screen.getByRole("columnheader", { name: "Remove" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Song" })).toBeInTheDocument();
  });

  it("only renders the rows of the tracks that were added", () => {
    const tracks = [track, { ...track, id: "t2", name: "Other" }];
    const action = { label: "Add", render: vi.fn(({ name }: typeof track) => name) };
    const { rerender } = render(<TrackTable label="Tracks" tracks={tracks} action={action} />);
    action.render.mockClear();

    const added = { ...track, id: "t3", name: "New" };
    rerender(<TrackTable label="Tracks" tracks={[...tracks, added]} action={action} />);

    expect(action.render.mock.calls).toEqual([[added]]);
  });

  describe("when the track that has the focus leaves the list", () => {
    const [first, second, third] = ["First", "Second", "Third"].map((name) => ({
      ...track,
      id: name,
      name
    }));
    const action = {
      label: "Remove",
      render: ({ name }: typeof track) => <button>Remove {name}</button>
    };
    const removeButton = (name: string) => screen.getByRole("button", { name: `Remove ${name}` });

    it("moves the focus to the same control of the next track", () => {
      const { rerender } = render(
        <TrackTable label="Tracks" tracks={[first, second, third]} action={action} />
      );
      act(() => removeButton("Second").focus());

      rerender(<TrackTable label="Tracks" tracks={[first, third]} action={action} />);

      expect(removeButton("Third")).toHaveFocus();
    });

    it("moves the focus to the previous track when it was the last one", () => {
      const { rerender } = render(
        <TrackTable label="Tracks" tracks={[first, second, third]} action={action} />
      );
      act(() => removeButton("Third").focus());

      rerender(<TrackTable label="Tracks" tracks={[first, second]} action={action} />);

      expect(removeButton("Second")).toHaveFocus();
    });

    it("skips the tracks that left with it", () => {
      const again = { ...first };
      const { rerender } = render(
        <TrackTable label="Tracks" tracks={[first, second, again, third]} action={action} />
      );
      act(() => screen.getAllByRole("button", { name: "Remove First" })[1].focus());

      rerender(<TrackTable label="Tracks" tracks={[second, third]} action={action} />);

      expect(removeButton("Third")).toHaveFocus();
    });

    it("leaves the focus alone when it is elsewhere", () => {
      const { rerender } = render(
        <>
          <TrackTable label="Tracks" tracks={[first, second, third]} action={action} />
          <button>Elsewhere</button>
        </>
      );
      act(() => removeButton("Second").focus());
      act(() => screen.getByRole("button", { name: "Elsewhere" }).focus());

      rerender(
        <>
          <TrackTable label="Tracks" tracks={[first, third]} action={action} />
          <button>Elsewhere</button>
        </>
      );

      expect(screen.getByRole("button", { name: "Elsewhere" })).toHaveFocus();
    });
  });

  describe("with many tracks", () => {
    const ROW_HEIGHT = 56;
    const many = Array.from({ length: 2000 }, (_, index) => ({
      ...track,
      name: `Song ${index + 1}`
    }));
    const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
    const indexes = () => rows().map((row) => Number(row.getAttribute("aria-rowindex")));
    /** How far below the top of what scrolls the content before the table goes. */
    let above = 0;

    beforeEach(() => {
      // jsdom has no layout: give every row the height it has in a browser.
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
        this: HTMLElement
      ) {
        return this instanceof HTMLTableRowElement ? ROW_HEIGHT : 0;
      });
      // Whatever can scroll fills the view, and is as high as the table.
      vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(window.innerHeight);
      // Only once it has rows: before, nothing overflows.
      vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(function (
        this: Element
      ) {
        return this.querySelector("tbody tr") ? above + (many.length + 1) * ROW_HEIGHT : 0;
      });
      // The rows start at the top of what scrolls, and move up as it scrolls.
      vi.spyOn(HTMLTableSectionElement.prototype, "getBoundingClientRect").mockImplementation(
        function (this: HTMLElement) {
          let top = above - window.scrollY;
          for (let parent = this.parentElement; parent; parent = parent.parentElement) {
            top -= parent.scrollTop;
          }
          return { top } as DOMRect;
        }
      );
    });

    afterEach(() => {
      vi.restoreAllMocks();
      window.scrollY = 0;
      above = 0;
    });

    it("only has the rows near the view, and tells screen readers how many there are", () => {
      render(<TrackTable label="Tracks" tracks={many} />);

      const table = screen.getByRole("table", { name: "Tracks" });
      expect(table).toHaveAttribute("aria-rowcount", "2001");
      expect(within(table).getAllByRole("row")[0]).toHaveAttribute("aria-rowindex", "1");
      expect(rows().length).toBeGreaterThanOrEqual(Math.ceil(window.innerHeight / ROW_HEIGHT));
      expect(rows().length).toBeLessThan(50);
      expect(rows()[0]).toHaveTextContent(/^1Song 1Ada/);
      expect(indexes()[0]).toBe(2);
    });

    it("shows the rows that come into view as the page scrolls", () => {
      render(<TrackTable label="Tracks" tracks={many} />);

      window.scrollY = 1000 * ROW_HEIGHT;
      fireEvent.scroll(window);

      expect(rows().length).toBeLessThan(50);
      expect(screen.getByRole("rowheader", { name: "Song 1001" })).toBeInTheDocument();
      expect(screen.queryByRole("rowheader", { name: "Song 1" })).not.toBeInTheDocument();
      expect(indexes()).toContain(1002);
    });

    it("follows whatever element scrolls the page", () => {
      render(
        <div data-testid="scroller" style={{ overflowY: "auto" }}>
          <TrackTable label="Tracks" tracks={many} />
        </div>
      );
      const scroller = screen.getByTestId("scroller");

      scroller.scrollTop = 1000 * ROW_HEIGHT;
      fireEvent.scroll(scroller);

      expect(screen.getByRole("rowheader", { name: "Song 1001" })).toBeInTheDocument();
      expect(rows().length).toBeLessThan(50);
    });

    it("keeps the row that has the focus, even out of view", () => {
      render(
        <TrackTable
          label="Tracks"
          tracks={many}
          action={{ label: "Add", render: ({ name }) => <button>Add {name}</button> }}
        />
      );
      const button = screen.getByRole("button", { name: "Add Song 2" });
      act(() => button.focus());

      window.scrollY = 1000 * ROW_HEIGHT;
      fireEvent.scroll(window);

      expect(screen.getByRole("rowheader", { name: "Song 1001" })).toBeInTheDocument();
      expect(button).toBeInTheDocument();
      expect(button).toHaveFocus();
      expect(indexes()).toContain(3);
    });

    it("shows the rows in view when what scrolls was already scrolled", () => {
      const { rerender } = render(<div data-testid="scroller" style={{ overflowY: "auto" }} />);
      screen.getByTestId("scroller").scrollTop = 1000 * ROW_HEIGHT;

      rerender(
        <div data-testid="scroller" style={{ overflowY: "auto" }}>
          <TrackTable label="Tracks" tracks={many} />
        </div>
      );

      expect(screen.getByRole("rowheader", { name: "Song 1001" })).toBeInTheDocument();
    });

    it("shows the rows in view after what comes before the table changes size", () => {
      render(<TrackTable label="Tracks" tracks={many} />);

      above = 5000;
      window.scrollY = above + 1000 * ROW_HEIGHT;
      fireEvent.scroll(window);

      expect(screen.getByRole("rowheader", { name: "Song 1001" })).toBeInTheDocument();
    });

    it("keeps the row that has the focus while another window has it", () => {
      render(
        <TrackTable
          label="Tracks"
          tracks={many}
          action={{ label: "Add", render: ({ name }) => <button>Add {name}</button> }}
        />
      );
      const button = screen.getByRole("button", { name: "Add Song 2" });
      act(() => button.focus());

      // When another window gets the focus, the button loses it but stays the active element.
      fireEvent.blur(button);
      window.scrollY = 1000 * ROW_HEIGHT;
      fireEvent.scroll(window);

      expect(button).toBeInTheDocument();
      expect(button).toHaveFocus();
    });

    it("does not render again the rows that stay in view as the page scrolls", () => {
      const action = { label: "Add", render: vi.fn(({ name }: typeof track) => name) };
      render(<TrackTable label="Tracks" tracks={many} action={action} />);
      action.render.mockClear();

      window.scrollY = 3 * ROW_HEIGHT;
      fireEvent.scroll(window);

      const names = action.render.mock.calls.map(([{ name }]) => name);
      expect(names.length).toBeGreaterThan(0);
      expect(names.length).toBeLessThanOrEqual(3);
      expect(names).not.toContain("Song 1");
    });

    it("lets the row go once the focus leaves the table", () => {
      render(
        <>
          <TrackTable
            label="Tracks"
            tracks={many}
            action={{ label: "Add", render: ({ name }) => <button>Add {name}</button> }}
          />
          <button>Elsewhere</button>
        </>
      );
      act(() => screen.getByRole("button", { name: "Add Song 2" }).focus());
      act(() => screen.getByRole("button", { name: "Elsewhere" }).focus());

      window.scrollY = 1000 * ROW_HEIGHT;
      fireEvent.scroll(window);

      expect(screen.queryByRole("button", { name: "Add Song 2" })).not.toBeInTheDocument();
    });
  });
});

describe("TrackTable sorting", () => {
  const sortable = (
    sorting: Partial<NonNullable<TrackTableProps<typeof track>["sorting"]>> = {}
  ) => {
    const onSort = vi.fn();
    render(
      <TrackTable label="Tracks" tracks={[track]} sorting={{ order: "asc", onSort, ...sorting }} />
    );
    return onSort;
  };
  const header = (name: string) => screen.getByRole("columnheader", { name });

  it("has no sort controls without sorting", () => {
    render(<TrackTable label="Tracks" tracks={[track]} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(header("Title")).not.toHaveAttribute("aria-sort");
  });

  it("sorts by a column when its header is used, with the keyboard too", async () => {
    const user = userEvent.setup();
    const onSort = sortable();

    await user.click(screen.getByRole("button", { name: "Title" }));
    screen.getByRole("button", { name: "Duration" }).focus();
    await user.keyboard("{Enter}");
    screen.getByRole("button", { name: "Album" }).focus();
    await user.keyboard(" ");

    expect(onSort.mock.calls).toEqual([["title"], ["duration"], ["album"]]);
    expect(screen.getByRole("button", { name: "Artist" })).toBeInTheDocument();
    // The position is not a column the tracks can be sorted by.
    expect(screen.queryByRole("button", { name: "#" })).not.toBeInTheDocument();
  });

  it.each([
    ["asc", "ascending"],
    ["desc", "descending"]
  ] as const)("tells screen readers the column is sorted in %s order", (order, ariaSort) => {
    sortable({ column: "artist", order });

    expect(header("Artist")).toHaveAttribute("aria-sort", ariaSort);
    for (const name of ["Title", "Album", "Duration"]) {
      expect(header(name)).not.toHaveAttribute("aria-sort");
    }
  });

  it("can be disabled, saying why and still telling how the tracks are sorted", async () => {
    const user = userEvent.setup();
    const onSort = sortable({
      column: "title",
      order: "desc",
      disabled: true,
      disabledReason: "Not yet"
    });
    const artist = screen.getByRole("button", { name: "Artist" });

    await user.click(artist);
    artist.focus();
    await user.keyboard("{Enter}");

    // Still reachable with the keyboard, to be told why.
    expect(artist).toHaveFocus();
    expect(artist).toHaveAttribute("aria-disabled", "true");
    expect(artist).toHaveAccessibleDescription("Not yet");
    expect(screen.getByText("Not yet")).toBeVisible();
    expect(header("Title")).toHaveAttribute("aria-sort", "descending");
    expect(onSort).not.toHaveBeenCalled();
  });

  it("says nothing more once it is enabled", () => {
    sortable({ disabledReason: "Not yet" });

    expect(screen.getByRole("button", { name: "Artist" })).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByText("Not yet")).not.toBeInTheDocument();
  });
});
