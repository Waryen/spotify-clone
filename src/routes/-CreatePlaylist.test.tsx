import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  createError,
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  createTrack
} from "@/testing/fixtures";
import { type MockRequest, mockSpotify } from "@/testing/mockSpotify";
import { renderWithProviders } from "@/testing/renderWithProviders";

type Reply = Awaited<ReturnType<Parameters<typeof mockSpotify>[0]>>;

const MIX = createPlaylistResponse({ id: "p1", name: "Mix" });

/** Creates what is asked for. The other playlists have a track, and the new one has none. */
const succeed = ({ body }: MockRequest): Reply => ({
  status: 201,
  data: createPlaylistResponse({ id: "new", description: null, ...JSON.parse(body!) })
});

const setup = async (
  create: (request: MockRequest) => Reply | Promise<Reply> = succeed,
  library = [MIX]
) => {
  const user = userEvent.setup();
  const requests = mockSpotify((request) => {
    if (request.method === "POST") return create(request);
    if (request.url.includes("/me/playlists")) return { data: createPage(library) };
    const items = request.url.includes("/new/") ? [] : [createPlaylistItem(createTrack())];
    return { data: createPage(items) };
  });
  const view = renderWithProviders(undefined);
  const sidebar = within(await screen.findByRole("complementary", { name: "Your Library" }));
  await (library.length > 0
    ? sidebar.findByRole("link", { name: /^Mix/ })
    : sidebar.findByText("You have no playlists yet."));
  const opener = sidebar.getByRole("button", { name: "Create" });
  await user.click(opener);
  const dialog = within(await screen.findByRole("dialog", { name: "Create playlist" }));
  const creations = () => requests.filter(({ method }) => method === "POST");
  return { ...view, user, sidebar, opener, dialog, creations };
};

const nameIn = (dialog: ReturnType<typeof within>) =>
  dialog.getByRole("textbox", { name: /^Name/ });

describe("the dialog to create a playlist", () => {
  it("asks for a required name, which has the focus, and an optional description", async () => {
    const { dialog } = await setup();

    expect(nameIn(dialog)).toHaveFocus();
    expect(nameIn(dialog)).toBeRequired();
    expect(dialog.getByRole("textbox", { name: /^Description/ })).not.toBeRequired();
    expect(dialog.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Create" })).toBeInTheDocument();
  });

  it.each(["", "   "])("asks for a name when it is %j, and sends nothing", async (name) => {
    const { dialog, user, creations } = await setup();
    if (name) await user.type(nameIn(dialog), name);

    await user.click(dialog.getByRole("button", { name: "Create" }));

    expect(nameIn(dialog)).toBeInvalid();
    expect(nameIn(dialog)).toHaveAccessibleDescription("Enter a name for the playlist.");
    expect(nameIn(dialog)).toHaveFocus();
    expect(creations()).toEqual([]);

    await user.type(nameIn(dialog), "Rock");
    expect(nameIn(dialog)).toBeValid();
  });

  it.each<[string, (user: ReturnType<typeof userEvent.setup>) => Promise<void>]>([
    ["Escape", (user) => user.keyboard("{Escape}")],
    ["Cancel", (user) => user.click(screen.getByRole("button", { name: "Cancel" }))],
    ["the close button", (user) => user.click(screen.getByRole("button", { name: "Close" }))]
  ])("closes with %s without creating anything, and forgets the text", async (_, close) => {
    const { dialog, user, opener, creations } = await setup();
    await user.type(nameIn(dialog), "Rock");

    await close(user);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(creations()).toEqual([]);

    await user.click(opener);
    expect(screen.getByRole("textbox", { name: /^Name/ })).toHaveValue("");
  });
});

describe("creating a playlist", () => {
  it("shows it on top of the library, where it opens only once Spotify confirms it", async () => {
    const confirmation = Promise.withResolvers<void>();
    const { dialog, user, sidebar, history, creations } = await setup(async (request) => {
      await confirmation.promise;
      return succeed(request);
    });

    await user.type(nameIn(dialog), "  Rock {Enter}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const items = sidebar.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Rock");
    expect(within(items[0]).queryByRole("link")).not.toBeInTheDocument();
    expect(items[1]).toHaveTextContent("Mix");
    confirmation.resolve();

    expect(await screen.findByRole("heading", { level: 1, name: "Rock" })).toBeInTheDocument();
    expect(await screen.findByText(/no tracks in this playlist/)).toBeInTheDocument();
    expect(history.location.href).toBe("/playlists/new");
    expect(sidebar.getAllByRole("link")[0]).toHaveAccessibleName("Rock Playlist · 0 tracks");
    expect(sidebar.getAllByRole("link")[0]).toHaveAttribute("aria-current", "page");
    expect(creations().map(({ body }) => JSON.parse(body!))).toEqual([{ name: "Rock" }]);
  });

  it("sends the description, which the page of the playlist shows", async () => {
    const { dialog, user, creations } = await setup();
    await user.type(nameIn(dialog), "Rock");
    await user.type(dialog.getByRole("textbox", { name: /^Description/ }), "Loud songs");

    await user.click(dialog.getByRole("button", { name: "Create" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Rock" })).toBeInTheDocument();
    expect(screen.getByText("Loud songs")).toBeInTheDocument();
    expect(creations().map(({ body }) => JSON.parse(body!))).toEqual([
      { name: "Rock", description: "Loud songs" }
    ]);
  });

  it("takes it out of an empty library again when Spotify rejects it", async () => {
    const rejection = Promise.withResolvers<void>();
    const { dialog, user, sidebar, history } = await setup(async () => {
      await rejection.promise;
      return { status: 500, data: createError(500, "Oops") };
    }, []);

    await user.type(nameIn(dialog), "Rock{Enter}");
    expect(sidebar.getByRole("listitem")).toHaveTextContent("Rock");
    expect(sidebar.queryByText("You have no playlists yet.")).not.toBeInTheDocument();
    rejection.resolve();

    expect(await sidebar.findByText("You have no playlists yet.")).toBeInTheDocument();
    expect(sidebar.queryByText("Rock")).not.toBeInTheDocument();
    expect(history.location.href).toBe("/");
  });
});
