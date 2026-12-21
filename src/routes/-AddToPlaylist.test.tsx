import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";

import {
  createError,
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  createTrack,
  createUser,
  USER
} from "@/testing/fixtures";
import { type MockRequest, mockSpotify } from "@/testing/mockSpotify";
import { renderWithProviders } from "@/testing/renderWithProviders";
import { RequestStatus } from "@/types/requests";

type Reply = Awaited<ReturnType<Parameters<typeof mockSpotify>[0]>>;

const FAILURE: Reply = { status: 500, data: createError(500, "Oops") };
const STRANGER = createUser({ id: "user-2", display_name: "Grace" });
const LIBRARY = [
  createPlaylistResponse({ id: "p1", name: "Mix", items: { total: 3 } }),
  createPlaylistResponse({ id: "p2", name: "Focus", owner: STRANGER }),
  createPlaylistResponse({ id: "p3", name: "Team", owner: STRANGER, collaborative: true })
];
const IN_PLAYLIST = createTrack({ id: "in", name: "In the playlist" });
const NEW = createTrack({ id: "new", name: "New" });

interface Answers {
  /** The tracks of a playlist, from an offset. */
  items?: (offset: number, request: MockRequest) => Reply | Promise<Reply>;
  add?: (request: MockRequest) => Reply | Promise<Reply>;
}

/** Answers the library, a search with two results, and the tracks of every playlist with one. */
const mockApi = ({
  items = () => ({ data: createPage([createPlaylistItem(IN_PLAYLIST)]) }),
  add = () => ({ status: 201, data: { snapshot_id: "s2" } })
}: Answers = {}) =>
  mockSpotify((request) => {
    const { method, url } = request;
    if (method === "POST") return add(request);
    if (url.includes("/me/playlists")) return { data: createPage(LIBRARY) };
    if (url.includes("/search?")) return { data: { tracks: createPage([IN_PLAYLIST, NEW]) } };
    return items(Number(new URL(url).searchParams.get("offset")), request);
  });

const open = (url: string) => {
  const user = userEvent.setup();
  const view = renderWithProviders(undefined, {
    url,
    preloadedState: {
      authentication: { status: RequestStatus.SUCCESS, user: { id: USER.id, name: "Ada" } }
    }
  });
  return { ...view, user };
};
const main = async () => within(await screen.findByRole("main"));
const results = async () => within(await screen.findByRole("table", { name: "Results for “ada”" }));
const rowOf = async (name: string) =>
  within((await (await results()).findByRole("rowheader", { name })).closest("tr")!);
const addButton = (name: string) => screen.findByRole("button", { name: `Add ${name}` });
/** The button once the whole playlist has loaded. */
const readyAddButton = async (name: string) => {
  const button = await addButton(name);
  await vi.waitFor(() => expect(button).toBeEnabled());
  return button;
};
const libraryLink = (name: string) => screen.findByRole("link", { name: new RegExp(`^${name}`) });
const searches = (requests: MockRequest[]) =>
  requests.filter(({ url }) => url.includes("/search?"));

beforeEach(() => {
  vi.spyOn(toast, "success").mockReturnValue("");
  vi.spyOn(toast, "error").mockReturnValue("");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("adding a search result to the selected playlist", () => {
  it("names the playlist, and offers to add only the results not in it yet", async () => {
    mockApi();
    open("/playlists/p1?q=ada");

    const page = await main();
    expect(await page.findByText(/^Adding to/)).toHaveTextContent("Adding to Mix");
    await readyAddButton("New");
    const added = await rowOf("In the playlist");
    expect(added.getByText("Added")).toBeInTheDocument();
    expect(added.queryByRole("button")).not.toBeInTheDocument();
    expect((await results()).getByRole("columnheader", { name: "Add" })).toBeInTheDocument();
  });

  it("loads the rest of the playlist without a scroll, and only then lets results be added", async () => {
    const second = Promise.withResolvers<Reply>();
    const requests = mockApi({
      items: (offset) =>
        offset === 0
          ? { data: createPage([createPlaylistItem(IN_PLAYLIST)], "next") }
          : second.promise
    });
    open("/playlists/p1?q=ada");

    const button = await addButton("New");
    expect(button).toBeDisabled();
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Loading the tracks of Mix before results can be added"
    );
    await vi.waitFor(() =>
      expect(requests.filter(({ url }) => url.includes("offset=100"))).toHaveLength(1)
    );
    expect(button).toBeDisabled();
    second.resolve({ data: createPage([createPlaylistItem(NEW)]) });

    expect(await (await rowOf("New")).findByText("Added")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Add / })).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("offers to load the library again when it fails before the playlist is found", async () => {
    let failing = true;
    mockSpotify(({ url }) => {
      if (url.includes("/search?")) return { data: { tracks: createPage([NEW]) } };
      if (url.includes("/me/playlists")) {
        if (url.includes("offset=0")) return { data: createPage([LIBRARY[1]], "next") };
        if (failing) return FAILURE;
        return { data: createPage([LIBRARY[0]]) };
      }
      return { data: createPage([]) };
    });
    const { user } = open("/playlists/p1?q=ada");
    const page = await main();

    const retry = await page.findByRole("button", { name: "Try again" });
    expect(page.getByText("Your playlists could not be loaded.")).toBeInTheDocument();
    failing = false;
    await user.click(retry);

    expect(await page.findByText(/^Adding to/)).toHaveTextContent("Adding to Mix");
    await readyAddButton("New");
  });

  it("shows a result as added and counts it at once, then says so when Spotify confirms", async () => {
    const confirmation = Promise.withResolvers<Reply>();
    const requests = mockApi({ add: () => confirmation.promise });
    const { user } = open("/playlists/p1?q=ada");
    expect(await libraryLink("Mix")).toHaveAccessibleName("Mix Playlist · 3 tracks");

    await user.click(await readyAddButton("New"));

    expect((await rowOf("New")).getByText("Added")).toBeInTheDocument();
    expect(await libraryLink("Mix")).toHaveAccessibleName("Mix Playlist · 4 tracks");
    expect(toast.success).not.toHaveBeenCalled();
    confirmation.resolve({ status: 201, data: { snapshot_id: "s2" } });

    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith("Added to Mix"));
    expect((await rowOf("New")).getByText("Added")).toBeInTheDocument();
    const posts = requests.filter(({ method }) => method === "POST");
    expect(posts.map(({ url, body }) => [url, body])).toEqual([
      ["https://api.spotify.com/v1/playlists/p1/items", JSON.stringify({ uris: [NEW.uri] })]
    ]);
  });

  it("gives back the button and the previous count when Spotify rejects the addition", async () => {
    mockApi({ add: () => FAILURE });
    const { user } = open("/playlists/p1?q=ada");

    await user.click(await readyAddButton("New"));

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    await readyAddButton("New");
    expect(await libraryLink("Mix")).toHaveAccessibleName("Mix Playlist · 3 tracks");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows an error with a retry in place of the playlist when a page of it fails", async () => {
    let failing = true;
    mockApi({
      items: (offset) => {
        if (offset === 0) return { data: createPage([createPlaylistItem(IN_PLAYLIST)], "next") };
        return failing ? FAILURE : { data: createPage([]) };
      }
    });
    const { user } = open("/playlists/p1?q=ada");
    const page = await main();

    const retry = await page.findByRole("button", { name: "Try again" });
    expect(page.getByText("The tracks of Mix could not be loaded.")).toBeInTheDocument();
    expect(page.queryByText(/^Adding to/)).not.toBeInTheDocument();
    expect(await addButton("New")).toBeDisabled();

    failing = false;
    await user.click(retry);

    expect(await page.findByText(/^Adding to/)).toHaveTextContent("Adding to Mix");
    await readyAddButton("New");
    expect(page.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("asks for a playlist when none is selected, and keeps the results once one is", async () => {
    const requests = mockApi();
    const { user, router } = open("/?q=ada");
    const page = await main();

    expect(
      await page.findByText("Select a playlist in your library to add tracks to it.")
    ).toBeInTheDocument();
    await (await results()).findByRole("rowheader", { name: "New" });
    expect(page.queryByRole("button", { name: /^Add/ })).not.toBeInTheDocument();
    expect(page.queryByRole("columnheader", { name: "Add" })).not.toBeInTheDocument();

    await user.click(await libraryLink("Mix"));

    await readyAddButton("New");
    expect(page.getByText(/^Adding to/)).toHaveTextContent("Adding to Mix");
    expect(router.state.location.href).toBe("/playlists/p1?q=ada");
    expect(await libraryLink("Mix")).toHaveAttribute("aria-current", "page");
    expect(searches(requests)).toHaveLength(1);
  });

  it("leaves the search to show another playlist when one is already selected", async () => {
    mockApi();
    const { user, router } = open("/playlists/p1?q=ada");
    await readyAddButton("New");

    await user.click(await libraryLink("Team"));

    const page = await main();
    expect(await page.findByRole("heading", { level: 1, name: "Team" })).toBeInTheDocument();
    expect(page.queryByRole("table", { name: "Results for “ada”" })).not.toBeInTheDocument();
    expect(router.state.location.href).toBe("/playlists/p3");
  });

  it("explains why results cannot be added to a playlist that is neither mine nor collaborative", async () => {
    const requests = mockApi();
    open("/playlists/p2?q=ada");
    const page = await main();

    expect(
      await page.findByText(
        "Tracks cannot be added to Focus: only its owner can, as it is not collaborative."
      )
    ).toBeInTheDocument();
    await (await results()).findByRole("rowheader", { name: "New" });
    expect(page.queryByRole("button", { name: /^Add/ })).not.toBeInTheDocument();
    expect(page.queryByText(/^Adding to/)).not.toBeInTheDocument();
    expect(requests.filter(({ url }) => url.includes("/items?"))).toEqual([]);
  });

  it("says when Spotify does not give access to the tracks of the playlist", async () => {
    mockApi({ items: () => ({ status: 403, data: createError(403, "Forbidden") }) });
    open("/playlists/p3?q=ada");
    const page = await main();

    expect(
      await page.findByText(
        "Spotify does not give access to the tracks of Team here, so nothing can be added to it."
      )
    ).toBeInTheDocument();
    expect(page.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(page.queryByRole("button", { name: /^Add/ })).not.toBeInTheDocument();
  });

  it("leaves a page that does not exist as it is, even with a search", async () => {
    const requests = mockApi();
    open("/nowhere?q=ada");

    expect(
      await (await main()).findByRole("heading", { level: 1, name: "Page not found" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(searches(requests)).toEqual([]);
  });

  it("says when the selected playlist is not in the library", async () => {
    mockApi();
    open("/playlists/unknown?q=ada");
    const page = await main();

    expect(
      await page.findByText("This playlist is not in your library, so nothing can be added to it.")
    ).toBeInTheDocument();
    await (await results()).findByRole("rowheader", { name: "New" });
    expect(page.queryByRole("button", { name: /^Add/ })).not.toBeInTheDocument();
  });

  it("lets results be added to a collaborative playlist of someone else", async () => {
    mockApi();
    open("/playlists/p3?q=ada");

    await readyAddButton("New");
    expect((await main()).getByText(/^Adding to/)).toHaveTextContent("Adding to Team");
  });
});
