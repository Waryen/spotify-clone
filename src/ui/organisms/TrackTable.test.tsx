import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TrackTable } from "..";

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
});
