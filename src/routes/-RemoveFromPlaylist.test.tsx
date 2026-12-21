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
  createPlaylistResponse({ id: "p2", name: "Focus", owner: STRANGER, items: { total: 3 } }),
  createPlaylistResponse({
    id: "p3",
    name: "Team",
    owner: STRANGER,
    collaborative: true,
    items: { total: 3 }
  })
];
const TRACKS = ["First", "Second", "Third"].map((name) =>
  createTrack({ id: name.toLowerCase(), name })
);

/** Answers the library, the tracks of every playlist, and the removals with `remove`. */
const mockApi = (
  tracks = TRACKS,
  remove: (request: MockRequest) => Reply | Promise<Reply> = () => ({ data: { snapshot_id: "s" } })
) =>
  mockSpotify((request) => {
    if (request.method === "DELETE") return remove(request);
    if (request.url.includes("/me/playlists")) return { data: createPage(LIBRARY) };
    return { data: createPage(tracks.map(createPlaylistItem)) };
  });

const open = (playlistId = "p1") => {
  const user = userEvent.setup();
  renderWithProviders(undefined, {
    url: `/playlists/${playlistId}`,
    preloadedState: {
      authentication: { status: RequestStatus.SUCCESS, user: { id: USER.id, name: "Ada" } }
    }
  });
  return user;
};
const table = async (name = "Mix") =>
  within(await screen.findByRole("table", { name: `Tracks of ${name}` }));
const titles = async () =>
  (await table()).getAllByRole("rowheader").map(({ textContent }) => textContent);
const removeButton = (name: string) => screen.findByRole("button", { name: `Remove ${name}` });
const libraryLink = (name: string) => screen.findByRole("link", { name: new RegExp(`^${name}`) });

beforeEach(() => {
  vi.spyOn(toast, "success").mockReturnValue("");
  vi.spyOn(toast, "error").mockReturnValue("");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("removing a track from the open playlist", () => {
  it.each([
    ["p1", "Mix"],
    ["p3", "Team"]
  ])("offers to remove each track of a playlist I can edit (%s)", async (id, name) => {
    mockApi();
    open(id);

    const rows = await table(name);
    expect(rows.getByRole("columnheader", { name: "Remove" })).toBeInTheDocument();
    for (const title of ["First", "Second", "Third"]) {
      expect(await removeButton(title)).toBeInTheDocument();
    }
  });

  it("offers no removal in a playlist that is neither mine nor collaborative", async () => {
    mockApi();
    open("p2");

    const rows = await table("Focus");
    expect(rows.queryByRole("columnheader", { name: "Remove" })).not.toBeInTheDocument();
    expect(rows.queryByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it("takes the track out and counts it at once, without asking, then says so", async () => {
    const confirmation = Promise.withResolvers<Reply>();
    mockApi(TRACKS, () => confirmation.promise);
    const user = open();
    expect(await libraryLink("Mix")).toHaveAccessibleName("Mix Playlist · 3 tracks");

    await user.click(await removeButton("Second"));

    expect(await titles()).toEqual(["First", "Third"]);
    expect(await libraryLink("Mix")).toHaveAccessibleName("Mix Playlist · 2 tracks");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Ada · 2 tracks")).toBeInTheDocument();
    confirmation.resolve({ data: { snapshot_id: "s" } });

    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledExactlyOnceWith("Removed from Mix")
    );
  });

  it("puts the track back in its place when Spotify rejects the removal", async () => {
    mockApi(TRACKS, () => FAILURE);
    const user = open();

    await user.click(await removeButton("Second"));

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(await titles()).toEqual(["First", "Second", "Third"]);
    expect(await libraryLink("Mix")).toHaveAccessibleName("Mix Playlist · 3 tracks");
  });

  it("takes out every occurrence of a track", async () => {
    mockApi([TRACKS[0], TRACKS[1], TRACKS[0]]);
    const user = open();
    expect(await libraryLink("Mix")).toHaveAccessibleName("Mix Playlist · 3 tracks");

    await user.click((await screen.findAllByRole("button", { name: "Remove First" }))[1]);

    expect(await titles()).toEqual(["Second"]);
    expect(await libraryLink("Mix")).toHaveAccessibleName("Mix Playlist · 1 track");
  });

  it("says that the playlist is empty once its last track is removed", async () => {
    mockApi([TRACKS[0]]);
    const user = open();

    await user.click(await removeButton("First"));

    expect(await screen.findByText(/no tracks.*search for tracks/i)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("moves the focus to the next remove button, or the previous one for the last track", async () => {
    mockApi();
    const user = open();

    (await removeButton("Second")).focus();
    await user.keyboard("{Enter}");
    expect(await removeButton("Third")).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(await removeButton("First")).toHaveFocus();
  });

  it("asks for the next page from where it starts once a track loaded before it is removed", async () => {
    let failures = 1;
    const requests = mockSpotify(({ method, url }) => {
      if (method === "DELETE") return { data: { snapshot_id: "s" } };
      if (url.includes("/me/playlists")) return { data: createPage(LIBRARY) };
      const offset = new URL(url).searchParams.get("offset");
      if (offset === "0") return { data: createPage([createPlaylistItem(TRACKS[0])], "next") };
      return failures-- > 0 ? FAILURE : { data: createPage([createPlaylistItem(TRACKS[1])]) };
    });
    const user = open();
    expect(await screen.findByText("More tracks could not be loaded.")).toBeInTheDocument();

    await user.click(await removeButton("First"));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await removeButton("Second")).toBeInTheDocument();
    expect(screen.queryByText(/no tracks/i)).not.toBeInTheDocument();
    const offsets = requests
      .filter(({ method, url }) => method === "GET" && url.includes("/items?"))
      .map(({ url }) => new URL(url).searchParams.get("offset"));
    expect(offsets.slice(-2)).toEqual(["100", "99"]);
  });
});
