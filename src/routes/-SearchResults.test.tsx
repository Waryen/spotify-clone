import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  createError,
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  createTrack,
  PLAYLISTS
} from "@/testing/fixtures";
import { scrollToEnd } from "@/testing/intersectionObserver";
import { mockSpotify } from "@/testing/mockSpotify";
import { renderWithProviders } from "@/testing/renderWithProviders";
import { RequestStatus } from "@/types/requests";

type Reply = Awaited<ReturnType<Parameters<typeof mockSpotify>[0]>>;

const FAILURE: Reply = { status: 500, data: createError(500, "Oops") };
const resultsOf = (names: string[], next: string | null = null): Reply => ({
  data: {
    tracks: createPage(
      names.map((name) => createTrack({ name })),
      next
    )
  }
});

/** Answers the searches with `results`, and the rest with a library and a track. */
const mockSearch = (results: (query: string) => Reply | Promise<Reply>) =>
  mockSpotify(({ url }) => {
    if (url.includes("/search?")) return results(new URL(url).searchParams.get("q")!);
    if (url.includes("/me/playlists")) return { data: createPage(PLAYLISTS) };
    return { data: createPage([createPlaylistItem(createTrack({ name: "In the playlist" }))]) };
  });

const open = (url: string) => renderWithProviders(undefined, { url });
const main = async () => within(await screen.findByRole("main"));
const search = async (text: string) => {
  const user = userEvent.setup();
  const field = await screen.findByRole("searchbox");
  await user.clear(field);
  await user.type(field, `${text}{Enter}`);
};
const titles = () => screen.queryAllByRole("rowheader").map(({ textContent }) => textContent);

describe("the results of a search", () => {
  it.each(["/", "/playlists/p1", "/playlists/unknown", "/nowhere"])(
    "replace the content of %s",
    async (url) => {
      mockSearch(() => resultsOf(["Zebra", "Apple"]));
      open(url);

      await search("ada");

      const page = await main();
      expect(
        await page.findByRole("heading", { level: 1, name: "Results for “ada”" })
      ).toBeInTheDocument();
      const table = within(await page.findByRole("table", { name: "Results for “ada”" }));
      const rows = table.getAllByRole("row").map(({ textContent }) => textContent);
      expect(rows).toEqual([
        "#TitleArtistAlbumDuration",
        "1ZebraAda, GraceAlbum3:00",
        "2AppleAda, GraceAlbum3:00"
      ]);
      expect(page.getAllByRole("heading")).toHaveLength(1);
    }
  );

  it("are shown for the query of the URL, and announced as loading", async () => {
    const results = Promise.withResolvers<Reply>();
    mockSearch(() => results.promise);
    open("/?q=ada");

    const page = await main();
    expect(await page.findByText("Loading the results")).toBeInTheDocument();
    expect(page.getByRole("heading", { name: "Results for “ada”" })).toBeInTheDocument();
    results.resolve(resultsOf(["Song"]));

    expect(await page.findByRole("rowheader", { name: "Song" })).toBeInTheDocument();
    expect(page.queryByRole("status")).not.toBeInTheDocument();
  });

  it("are only those of the last search", async () => {
    const old = Promise.withResolvers<Reply>();
    const requests = mockSearch((query) => (query === "old" ? old.promise : resultsOf(["New"])));
    open("/?q=old");
    await vi.waitFor(() => expect(requests.some(({ url }) => url.includes("/search?"))).toBe(true));

    await search("new");
    expect(await screen.findByRole("rowheader", { name: "New" })).toBeInTheDocument();
    old.resolve(resultsOf(["Old"]));
    // Long enough for the late results to be shown, if they were.
    await new Promise((done) => setTimeout(done, 50));

    expect(titles()).toEqual(["New"]);
  });

  it("keep the playlist selected, and give way to its tracks after an empty search", async () => {
    mockSearch(() => resultsOf(["Found"]));
    const { store } = open("/playlists/p1");
    expect(await screen.findByRole("rowheader", { name: "In the playlist" })).toBeInTheDocument();

    await search("ada");
    expect(await screen.findByRole("rowheader", { name: "Found" })).toBeInTheDocument();
    expect(titles()).toEqual(["Found"]);
    expect(screen.getByRole("link", { name: /^Mix/ })).toHaveAttribute("aria-current", "page");

    await search("  ");
    expect(await screen.findByRole("rowheader", { name: "In the playlist" })).toBeInTheDocument();
    expect(titles()).toEqual(["In the playlist"]);
    expect(screen.getByRole("heading", { level: 1, name: "Mix" })).toBeInTheDocument();
    expect(store.getState().search).toMatchObject({ status: RequestStatus.IDLE, items: [] });
  });

  it("keep the playlist selected after a reload, however far it is in the library", async () => {
    mockSpotify(({ url }) => {
      if (url.includes("/search?")) return resultsOf(["Found"]);
      const index = Number(new URL(url).searchParams.get("offset")) / 50;
      const playlist = createPlaylistResponse({ id: `p${index}`, name: `Mix p${index}` });
      return { data: createPage([playlist], index < 4 ? "next" : null) };
    });
    open("/playlists/p2?q=ada");

    expect(await screen.findByRole("link", { name: /^Mix p2/ })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(await screen.findByRole("rowheader", { name: "Found" })).toBeInTheDocument();
  });

  it("are replaced by a message that names the query when no track matches", async () => {
    mockSearch(() => resultsOf([]));
    open("/?q=xyzzy");

    expect(await screen.findByText("No tracks match “xyzzy”.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("can be loaded again after a failure", async () => {
    const user = userEvent.setup();
    mockSearch(() => FAILURE);
    open("/?q=ada");
    const page = await main();
    const retry = await page.findByRole("button", { name: "Try again" });
    expect(page.getByText("The results could not be loaded.")).toBeInTheDocument();

    mockSearch(() => resultsOf(["Song"]));
    await user.click(retry);

    expect(await page.findByRole("rowheader", { name: "Song" })).toBeInTheDocument();
    expect(page.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("are completed near the end, and a failed page can be loaded again", async () => {
    const user = userEvent.setup();
    mockSearch(() => resultsOf(["First"], "next"));
    open("/?q=ada");
    expect(await screen.findByRole("rowheader", { name: "First" })).toBeInTheDocument();
    const page = await main();

    const failure = Promise.withResolvers<Reply>();
    mockSearch(() => failure.promise);
    scrollToEnd(screen.getByRole("main"));
    expect(await page.findByText("Loading more results")).toBeInTheDocument();
    expect(titles()).toEqual(["First"]);
    failure.resolve(FAILURE);
    const retry = await page.findByRole("button", { name: "Try again" });
    expect(page.getByText("More results could not be loaded.")).toBeInTheDocument();
    expect(titles()).toEqual(["First"]);

    mockSearch(() => resultsOf(["Second"]));
    await user.click(retry);
    await vi.waitFor(() => expect(titles()).toEqual(["First", "Second"]));
    expect(page.queryByRole("status")).not.toBeInTheDocument();
  });
});
