import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  createError,
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  createTrack
} from "@/testing/fixtures";
import { mockSpotify } from "@/testing/mockSpotify";
import { renderWithProviders } from "@/testing/renderWithProviders";
import { RequestStatus } from "@/types/requests";

type Reply = Awaited<ReturnType<Parameters<typeof mockSpotify>[0]>>;

const MIX = createPlaylistResponse({ id: "p1", name: "Mix", items: { total: 2 } });
const libraryOf = (...playlists: (typeof MIX)[]): Reply => ({ data: createPage(playlists) });
const tracksOf = (...names: string[]): Reply => ({
  data: createPage(names.map((name) => createPlaylistItem(createTrack({ name }))))
});
const FAILURE: Reply = { status: 500, data: createError(500, "Oops") };

/** Answers the two requests the page depends on. */
const mockPage = (library: Reply | Promise<Reply>, tracks: Reply | Promise<Reply>) =>
  mockSpotify(({ url }) => (url.includes("/me/playlists") ? library : tracks));

const openPlaylist = (id = "p1") => renderWithProviders(undefined, { url: `/playlists/${id}` });
const main = async () => within(await screen.findByRole("main"));

describe("the header of a playlist", () => {
  it("shows the cover, name, description, owner and track count", async () => {
    mockPage(
      libraryOf({
        ...MIX,
        description: "My mix",
        images: [{ url: "data:image/png,mix" }],
        owner: { id: "user-2", display_name: "Grace" }
      }),
      tracksOf("Song")
    );
    openPlaylist();

    const page = await main();
    expect(await page.findByRole("heading", { level: 1, name: "Mix" })).toBeInTheDocument();
    expect(page.getByText("My mix")).toBeInTheDocument();
    expect(page.getByText("Grace · 2 tracks")).toBeInTheDocument();
    expect(screen.getByRole("main").querySelector("img")).toHaveAttribute(
      "src",
      "data:image/png,mix"
    );
  });
});

describe("the tracks of a playlist", () => {
  it("are listed in order", async () => {
    mockPage(libraryOf(MIX), tracksOf("Zebra", "Apple"));
    openPlaylist();

    const table = within(await screen.findByRole("table", { name: "Tracks of Mix" }));
    expect(table.getAllByRole("rowheader").map(({ textContent }) => textContent)).toEqual([
      "Zebra",
      "Apple"
    ]);
  });

  it("are announced as loading, after the playlist itself", async () => {
    const library = Promise.withResolvers<Reply>();
    const tracks = Promise.withResolvers<Reply>();
    mockPage(library.promise, tracks.promise);
    openPlaylist();

    const page = await main();
    expect(await page.findByText("Loading the playlist")).toBeInTheDocument();
    expect(page.getByText("Loading the tracks")).toBeInTheDocument();

    library.resolve(libraryOf(MIX));
    expect(await page.findByRole("heading", { name: "Mix" })).toBeInTheDocument();
    expect(page.queryByText("Loading the playlist")).not.toBeInTheDocument();
    expect(page.getByText("Loading the tracks")).toBeInTheDocument();

    tracks.resolve(tracksOf("Song"));
    expect(await page.findByRole("table")).toBeInTheDocument();
    expect(page.queryByRole("status")).not.toBeInTheDocument();
  });

  it("are replaced by an invitation to search when there are none", async () => {
    mockPage(libraryOf(MIX), tracksOf());
    openPlaylist();

    expect(await screen.findByText(/no tracks.*search for tracks/i)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("can be loaded again after a failure", async () => {
    const user = userEvent.setup();
    mockPage(libraryOf(MIX), FAILURE);
    openPlaylist();
    const page = await main();
    const retry = await page.findByRole("button", { name: "Try again" });
    expect(page.getByText("The tracks could not be loaded.")).toBeInTheDocument();

    mockPage(libraryOf(MIX), tracksOf("Song"));
    await user.click(retry);

    expect(await page.findByRole("rowheader", { name: "Song" })).toBeInTheDocument();
    expect(page.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("are replaced by a link to Spotify when it denies access to them", async () => {
    // Spotify does not give the track count of such a playlist either.
    mockPage(libraryOf({ ...MIX, items: undefined }), {
      status: 403,
      data: createError(403, "Forbidden")
    });
    openPlaylist();

    const page = await main();
    const alert = within(await page.findByRole("alert"));
    expect(page.getByText("Ada")).toBeInTheDocument();
    expect(page.queryByText(/\d tracks?/)).not.toBeInTheDocument();
    expect(alert.getByText(/does not give access to the tracks/)).toBeInTheDocument();
    expect(alert.getByRole("link", { name: "Open in Spotify" })).toHaveAttribute(
      "href",
      "https://open.spotify.com/playlist/p1"
    );
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("load page after page in the background, and a failed page can be loaded again", async () => {
    const user = userEvent.setup();
    const rows = (table: HTMLElement) =>
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map(({ textContent }) => textContent?.slice(0, 5));
    const more = (name: string) => createPage([createPlaylistItem(createTrack({ name }))], "next");
    const failure = Promise.withResolvers<Reply>();
    mockSpotify(({ url }) => {
      if (url.includes("/me/playlists")) return libraryOf(MIX);
      return url.includes("offset=0") ? { data: more("AAAA") } : failure.promise;
    });
    openPlaylist();
    const table = await screen.findByRole("table");
    const main = screen.getByRole("main");

    // Without scrolling.
    expect(await within(main).findByText("Loading more tracks")).toBeInTheDocument();
    expect(rows(table)).toEqual(["1AAAA"]);
    failure.resolve(FAILURE);
    const retry = await within(main).findByRole("button", { name: "Try again" });
    expect(within(main).getByText("More tracks could not be loaded.")).toBeInTheDocument();
    expect(rows(table)).toEqual(["1AAAA"]);

    mockPage(libraryOf(MIX), tracksOf("BBBB"));
    await user.click(retry);
    // The tracks have nothing to focus: the table keeps the keyboard's place, not its headers.
    expect(screen.getByRole("region", { name: "Tracks of Mix" })).toHaveFocus();
    await vi.waitFor(() => expect(rows(table)).toEqual(["1AAAA", "2BBBB"]));
    expect(within(main).queryByRole("status")).not.toBeInTheDocument();
    // The count is the one of the playlist, not the number of tracks loaded.
    expect(within(main).getByText("Ada · 2 tracks")).toBeInTheDocument();
  });
});

describe("sorting the tracks of a playlist", () => {
  const item = (name: string, artist: string, album: string, seconds: number) =>
    createPlaylistItem(
      createTrack({
        id: name,
        name,
        artists: [{ name: artist }],
        album: { name: album, images: [] },
        duration_ms: seconds * 1000
      })
    );
  const ITEMS = [
    item("Bravo", "Cleo", "Alpha", 300),
    item("Charlie", "Ada", "Bravo", 100),
    item("Alpha", "Bea", "Charlie", 200)
  ];
  const titles = () =>
    within(screen.getByRole("table"))
      .getAllByRole("rowheader")
      .map(({ textContent }) => textContent);
  const header = (name: string) => screen.getByRole("columnheader", { name });
  const sortBy = (name: string) => screen.getByRole("button", { name });
  const SORT_HINT = "The tracks can be sorted once they have all loaded.";

  it("sorts them by a column in ascending, then descending order, then back to the playlist's", async () => {
    const user = userEvent.setup();
    mockPage(libraryOf(MIX), { data: createPage(ITEMS) });
    const { router } = openPlaylist();
    await screen.findByRole("table");
    await vi.waitFor(() => expect(sortBy("Artist")).not.toHaveAttribute("aria-disabled"));

    await user.click(sortBy("Artist"));
    expect(titles()).toEqual(["Charlie", "Alpha", "Bravo"]);
    expect(header("Artist")).toHaveAttribute("aria-sort", "ascending");
    expect(router.state.location.search).toEqual({ sort: "artist" });

    await user.click(sortBy("Artist"));
    expect(titles()).toEqual(["Bravo", "Alpha", "Charlie"]);
    expect(header("Artist")).toHaveAttribute("aria-sort", "descending");
    expect(router.state.location.search).toEqual({ sort: "artist", order: "desc" });

    await user.click(sortBy("Artist"));
    expect(titles()).toEqual(["Bravo", "Charlie", "Alpha"]);
    expect(header("Artist")).not.toHaveAttribute("aria-sort");
    expect(router.state.location.search).toEqual({});

    await user.click(sortBy("Duration"));
    expect(titles()).toEqual(["Charlie", "Alpha", "Bravo"]);
    await user.click(sortBy("Album"));
    expect(titles()).toEqual(["Bravo", "Charlie", "Alpha"]);
    await user.click(sortBy("Title"));
    expect(titles()).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("shows the sort the URL gives", async () => {
    mockPage(libraryOf(MIX), { data: createPage(ITEMS) });
    openPlaylist("p1?sort=duration&order=desc");

    await screen.findByRole("table");
    expect(titles()).toEqual(["Bravo", "Alpha", "Charlie"]);
    expect(header("Duration")).toHaveAttribute("aria-sort", "descending");
  });

  it("keeps the playlist's order when the URL gives an invalid sort", async () => {
    mockPage(libraryOf(MIX), { data: createPage(ITEMS) });
    openPlaylist("p1?sort=rating&order=desc");

    await screen.findByRole("table");
    expect(titles()).toEqual(["Bravo", "Charlie", "Alpha"]);
    for (const name of ["Title", "Artist", "Album", "Duration"]) {
      expect(header(name)).not.toHaveAttribute("aria-sort");
    }
  });

  it("is possible and shown only once every page has loaded, so that the rows do not move", async () => {
    const user = userEvent.setup();
    const last = Promise.withResolvers<Reply>();
    mockSpotify(({ url }) => {
      if (url.includes("/me/playlists")) return libraryOf(MIX);
      return url.includes("offset=0")
        ? { data: createPage(ITEMS.slice(0, 2), "next") }
        : last.promise;
    });
    openPlaylist("p1?sort=title");

    await screen.findByRole("table");
    expect(titles()).toEqual(["Bravo", "Charlie"]);
    expect(header("Title")).not.toHaveAttribute("aria-sort");
    expect(screen.getByRole("status")).toHaveTextContent("Loading more tracks");
    // Where the user looks, not below the tracks.
    expect(screen.getByText(SORT_HINT)).toBeVisible();
    for (const name of ["Title", "Artist", "Album", "Duration"]) {
      expect(sortBy(name)).toHaveAttribute("aria-disabled", "true");
      expect(sortBy(name)).toHaveAccessibleDescription(SORT_HINT);
    }

    last.resolve({ data: createPage(ITEMS.slice(2)) });
    await vi.waitFor(() => expect(sortBy("Title")).not.toHaveAttribute("aria-disabled"));
    expect(screen.queryByText(SORT_HINT)).not.toBeInTheDocument();
    expect(titles()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(header("Title")).toHaveAttribute("aria-sort", "ascending");
    await user.click(sortBy("Title"));
    expect(titles()).toEqual(["Charlie", "Bravo", "Alpha"]);
  });
});

describe("leaving a playlist", () => {
  it("forgets its tracks, so that coming back does not show outdated ones", async () => {
    mockPage(libraryOf(MIX), tracksOf("Song"));
    const { router, store } = openPlaylist();
    expect(await screen.findByRole("rowheader", { name: "Song" })).toBeInTheDocument();

    await act(() => router.navigate({ to: "/" }));

    expect(store.getState().playlistTracks).toMatchObject({
      status: RequestStatus.IDLE,
      items: []
    });
  });
});

describe("a playlist that cannot be shown", () => {
  it("is not found when it is not in the library, and its tracks are not asked for", async () => {
    const requests = mockPage(libraryOf(MIX), tracksOf("Song"));
    openPlaylist("unknown");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Playlist not found" })
    ).toBeInTheDocument();
    expect(requests.filter(({ url }) => url.includes("/items"))).toEqual([]);
  });

  it("is looked for in the whole library before it is not found", async () => {
    const last = Promise.withResolvers<Reply>();
    const requests = mockSpotify(({ url }) => {
      if (!url.includes("/me/playlists")) return tracksOf("Song");
      return url.includes("offset=0") ? { data: createPage([MIX], "next") } : last.promise;
    });
    openPlaylist("unknown");

    await vi.waitFor(() => expect(requests).toHaveLength(2));
    expect(screen.getByText("Loading the playlist")).toBeInTheDocument();
    expect(screen.queryByText("Playlist not found")).not.toBeInTheDocument();
    last.resolve({ data: createPage([]) });

    expect(await screen.findByText("Playlist not found")).toBeInTheDocument();
  });

  it("is shown once the library has loaded far enough, and no further", async () => {
    const requests = mockSpotify(({ url }) => {
      if (!url.includes("/me/playlists")) return tracksOf("Song");
      const index = Number(new URL(url).searchParams.get("offset")) / 50;
      const playlist = createPlaylistResponse({ id: `p${index}`, name: `Mix p${index}` });
      return { data: createPage([playlist], index < 4 ? "next" : null) };
    });
    openPlaylist("p2");

    expect(await screen.findByRole("heading", { level: 1, name: "Mix p2" })).toBeInTheDocument();
    expect(await screen.findByRole("rowheader", { name: "Song" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Mix p2/ })).toHaveAttribute("aria-current", "page");
    expect(requests.filter(({ url }) => url.includes("/me/playlists"))).toHaveLength(3);
  });

  it("can be loaded again when the library has failed", async () => {
    const user = userEvent.setup();
    mockPage(FAILURE, tracksOf("Song"));
    openPlaylist();
    const page = await main();
    const retry = await page.findByRole("button", { name: "Try again" });
    expect(page.queryByText("Playlist not found")).not.toBeInTheDocument();

    mockPage(libraryOf(MIX), tracksOf("Song"));
    await user.click(retry);

    expect(await page.findByRole("rowheader", { name: "Song" })).toBeInTheDocument();
  });
});
