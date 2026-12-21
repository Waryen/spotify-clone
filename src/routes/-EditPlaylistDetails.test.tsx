import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";

import {
  createError,
  createPage,
  createPlaylistResponse,
  createUser,
  USER
} from "@/testing/fixtures";
import { type MockRequest, mockSpotify } from "@/testing/mockSpotify";
import { renderWithProviders } from "@/testing/renderWithProviders";
import { RequestStatus } from "@/types/requests";

type Reply = Awaited<ReturnType<Parameters<typeof mockSpotify>[0]>>;

const STRANGER = createUser({ id: "user-2", display_name: "Grace" });
const LIBRARY = [
  createPlaylistResponse({ id: "p1", name: "Mix", description: "Old songs" }),
  createPlaylistResponse({ id: "p2", name: "Focus", owner: STRANGER }),
  createPlaylistResponse({ id: "p3", name: "Team", owner: STRANGER, collaborative: true }),
  createPlaylistResponse({ id: "p4", name: "Chill", description: null })
];

/** Answers the library, empty playlists, and the edits with `edit`. Returns the edits sent. */
const setup = (
  playlistId = "p1",
  edit: (request: MockRequest) => Reply | Promise<Reply> = () => ({ status: 200 })
) => {
  const requests = mockSpotify((request) => {
    if (request.method === "PUT") return edit(request);
    if (request.url.includes("/me/playlists")) return { data: createPage(LIBRARY) };
    return { data: createPage([]) };
  });
  const user = userEvent.setup();
  renderWithProviders(undefined, {
    url: `/playlists/${playlistId}`,
    preloadedState: {
      authentication: { status: RequestStatus.SUCCESS, user: { id: USER.id, name: "Ada" } }
    }
  });
  const edits = () =>
    requests.filter(({ method }) => method === "PUT").map(({ body }) => JSON.parse(body!));
  return { user, edits };
};

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const opener = () => screen.findByRole("button", { name: "Edit details" });
const libraryLink = (name: string) =>
  within(screen.getByRole("navigation", { name: "Playlists" })).queryByRole("link", {
    name: new RegExp(`^${name}`)
  });

const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await opener());
  const dialog = within(await screen.findByRole("dialog", { name: "Edit details" }));
  return {
    dialog,
    name: dialog.getByRole("textbox", { name: /^Name/ }),
    description: dialog.getByRole("textbox", { name: /^Description/ }),
    save: dialog.getByRole("button", { name: "Save" })
  };
};

beforeEach(() => {
  vi.spyOn(toast, "success").mockReturnValue("");
  vi.spyOn(toast, "error").mockReturnValue("");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the details of a playlist", () => {
  it("can be edited by its owner, in a dialog filled with them", async () => {
    const { user } = setup();
    await heading("Mix");

    const { name, description } = await openDialog(user);

    expect(name).toHaveValue("Mix");
    expect(name).toHaveFocus();
    expect(name).toBeRequired();
    expect(description).toHaveValue("Old songs");
    // Spotify cannot remove a description.
    expect(description).toBeRequired();
  });

  it.each([
    ["p2", "Focus"],
    ["p3", "Team"]
  ])("cannot be edited in a playlist I do not own (%s)", async (id, title) => {
    setup(id);

    expect(await heading(title)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit details" })).not.toBeInTheDocument();
  });

  it("change in the header and the library at once, then Spotify saves them", async () => {
    const confirmation = Promise.withResolvers<Reply>();
    const { user, edits } = setup("p1", () => confirmation.promise);
    await heading("Mix");
    const { name, description, save } = await openDialog(user);

    await user.clear(name);
    await user.type(name, "  Rock ");
    await user.clear(description);
    await user.type(description, "Loud{Enter}{Enter}songs");
    await user.click(save);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await opener()).toHaveFocus();
    expect(await heading("Rock")).toBeInTheDocument();
    expect(screen.getByText("Loud songs")).toBeInTheDocument();
    expect(libraryLink("Rock")).toBeInTheDocument();
    expect(libraryLink("Mix")).not.toBeInTheDocument();
    confirmation.resolve({ status: 200 });

    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith("Rock saved"));
    expect(edits()).toEqual([{ name: "Rock", description: "Loud songs" }]);
  });

  it("go back to the old ones with an error when Spotify rejects them", async () => {
    const rejection = Promise.withResolvers<void>();
    const { user } = setup("p1", async () => {
      await rejection.promise;
      return { status: 400, data: createError(400, "Invalid name") };
    });
    await heading("Mix");
    const { name, description, save } = await openDialog(user);
    await user.clear(name);
    await user.type(name, "Rock");
    await user.clear(description);
    await user.type(description, "Loud songs");
    await user.click(save);
    expect(await heading("Rock")).toBeInTheDocument();
    expect(screen.getByText("Loud songs")).toBeInTheDocument();
    expect(screen.queryByText("Old songs")).not.toBeInTheDocument();

    rejection.resolve();

    expect(await heading("Mix")).toBeInTheDocument();
    expect(screen.getByText("Old songs")).toBeInTheDocument();
    expect(libraryLink("Mix")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledExactlyOnceWith("Could not save the details of Mix", {
      description: "Invalid name"
    });
  });

  it.each(["", "   "])("need a name, and %j is refused", async (value) => {
    const { user, edits } = setup();
    await heading("Mix");
    const { name, save } = await openDialog(user);

    await user.clear(name);
    if (value) await user.type(name, value);
    await user.click(save);

    expect(name).toBeInvalid();
    expect(name).toHaveAccessibleDescription("Enter a name for the playlist.");
    expect(name).toHaveFocus();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    // The modal hides the page from screen readers.
    expect(screen.getByRole("heading", { level: 1, name: "Mix", hidden: true })).toBeVisible();
    expect(edits()).toEqual([]);
  });

  it.each(["", " \n "])(
    "keep their description, which Spotify cannot remove, and %j is refused",
    async (value) => {
      const { user, edits } = setup();
      await heading("Mix");
      const { name, description, save } = await openDialog(user);

      await user.type(name, " and more");
      await user.clear(description);
      if (value) await user.type(description, value);
      await user.click(save);

      expect(description).toBeInvalid();
      expect(description).toHaveAccessibleDescription(
        "Spotify cannot remove a description. Write a new one instead."
      );
      expect(description).toHaveFocus();
      expect(name).toBeValid();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByText("Old songs", { ignore: "textarea" })).toBeInTheDocument();
      expect(edits()).toEqual([]);
      expect(toast.success).not.toHaveBeenCalled();
    }
  );

  it("put the focus on the name first when the name and the description are refused", async () => {
    const { user, edits } = setup();
    await heading("Mix");
    const { name, description, save } = await openDialog(user);

    await user.clear(name);
    await user.clear(description);
    await user.click(save);

    expect(name).toBeInvalid();
    expect(description).toBeInvalid();
    expect(name).toHaveFocus();
    expect(edits()).toEqual([]);
  });

  it("have an optional description when the playlist has none", async () => {
    const { user, edits } = setup("p4");
    await heading("Chill");
    const { name, description, save } = await openDialog(user);
    expect(description).toHaveValue("");
    expect(description).not.toBeRequired();

    await user.clear(name);
    await user.type(name, "Calm");
    await user.click(save);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(description).toBeValid();
    await vi.waitFor(() => expect(edits()).toEqual([{ name: "Calm", description: "" }]));
  });

  it("are not sent again when nothing has changed", async () => {
    const { user, edits } = setup();
    await heading("Mix");
    const { name, save } = await openDialog(user);
    await user.type(name, "  ");

    await user.click(save);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await opener()).toHaveFocus();
    expect(edits()).toEqual([]);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("stay the same when the dialog is cancelled, which forgets the changes", async () => {
    const { user, edits } = setup();
    await heading("Mix");
    const { name, dialog } = await openDialog(user);
    await user.type(name, " and more");

    await user.click(dialog.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await opener()).toHaveFocus();
    expect(await heading("Mix")).toBeInTheDocument();
    expect(edits()).toEqual([]);
    expect((await openDialog(user)).name).toHaveValue("Mix");
  });
});
