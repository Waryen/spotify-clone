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
