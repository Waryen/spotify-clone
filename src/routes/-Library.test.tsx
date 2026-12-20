import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createError, createPage, createPlaylistResponse } from "@/testing/fixtures";
import { scrollToEnd } from "@/testing/intersectionObserver";
import { mockSpotify } from "@/testing/mockSpotify";
import { renderWithProviders } from "@/testing/renderWithProviders";

const library = () => screen.findByRole("complementary", { name: "Your Library" });
const answerWith = (...playlists: Parameters<typeof createPlaylistResponse>[0][]) =>
  mockSpotify(() => ({ data: createPage(playlists.map(createPlaylistResponse)) }));

describe("the library", () => {
  it("lists the playlists in order, with their cover, name and track count", async () => {
    answerWith(
      { id: "p2", name: "Zebra", items: { total: 12 }, images: [{ url: "data:image/png,zebra" }] },
      { id: "p1", name: "Apple", items: { total: 1 } }
    );
    renderWithProviders(undefined);

    const links = await within(await library()).findAllByRole("link");

    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/playlists/p2",
      "/playlists/p1"
    ]);
    expect(links[0]).toHaveAccessibleName("Zebra Playlist · 12 tracks");
    expect(links[1]).toHaveAccessibleName("Apple Playlist · 1 track");
    expect(links[0].querySelector("img")).toHaveAttribute("src", "data:image/png,zebra");
  });

  it("leaves out the track count when Spotify does not give it", async () => {
    answerWith({ name: "Followed", items: undefined });
    renderWithProviders(undefined);

    expect(await screen.findByRole("link", { name: /^Followed/ })).toHaveAccessibleName(
      "Followed Playlist"
    );
  });

  it.each([[null], [[]]])("shows a placeholder when the cover is %j", async (images) => {
    answerWith({ images });
    renderWithProviders(undefined);

    const link = await within(await library()).findByRole("link");

    expect(link.querySelector("img")).not.toBeInTheDocument();
    expect(link.querySelector("svg")).toBeInTheDocument();
  });

  it.each(["/playlists/p1", "/playlists/p1?q=ada&sort=title&order=desc"])(
    "marks only the playlist of %s as the current one",
    async (url) => {
      answerWith({ id: "p1", name: "Mix" }, { id: "p10", name: "Focus" });
      renderWithProviders(undefined, { url });

      expect(await screen.findByRole("link", { name: /^Mix/ })).toHaveAttribute(
        "aria-current",
        "page"
      );
      expect(screen.getByRole("link", { name: /^Focus/ })).not.toHaveAttribute("aria-current");
    }
  );

  it("opens a playlist with the Enter key", async () => {
    const user = userEvent.setup();
    answerWith({ id: "p1", name: "Mix" });
    const { history } = renderWithProviders(undefined, { url: "/?q=ada" });
    const link = await screen.findByRole("link", { name: /^Mix/ });
    expect(link).not.toHaveAttribute("aria-current");

    link.focus();
    await user.keyboard("{Enter}");

    await vi.waitFor(() => expect(history.location.href).toBe("/playlists/p1"));
    expect(link).toHaveAttribute("aria-current", "page");
  });

  it("says that the playlists are loading, then that there are none", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    mockSpotify(async () => {
      await promise;
      return { data: createPage([]) };
    });
    renderWithProviders(undefined);

    expect(await within(await library()).findByRole("status")).toHaveTextContent(
      "Loading your playlists"
    );
    expect(screen.queryByText("You have no playlists yet.")).not.toBeInTheDocument();
    resolve();

    expect(await screen.findByText("You have no playlists yet.")).toBeInTheDocument();
    expect(screen.queryByText("Loading your playlists")).not.toBeInTheDocument();
  });

  it("shows an error, and loads the playlists again", async () => {
    const user = userEvent.setup();
    mockSpotify(() => ({ status: 500, data: createError(500, "Oops") }));
    renderWithProviders(undefined);
    const retry = await within(await library()).findByRole("button", { name: "Try again" });
    expect(screen.getByText("Your playlists could not be loaded.")).toBeInTheDocument();

    answerWith({ name: "Mix" });
    await user.click(retry);

    expect(await screen.findByRole("link", { name: /^Mix/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("loads the next playlists near the end, and can try again", async () => {
    const user = userEvent.setup();
    const first = Array.from({ length: 2 }, (_, i) => createPlaylistResponse({ id: `a${i}` }));
    mockSpotify(({ url }) => ({
      data: createPage(first, url.includes("offset=0") ? "next" : null)
    }));
    renderWithProviders(undefined);
    const sidebar = await library();
    expect(await within(sidebar).findAllByRole("link")).toHaveLength(2);

    const failure = Promise.withResolvers<void>();
    mockSpotify(async () => {
      await failure.promise;
      return { status: 500, data: createError(500, "Oops") };
    });
    scrollToEnd(sidebar);
    expect(await within(sidebar).findByText("Loading more playlists")).toBeInTheDocument();
    failure.resolve();
    const retry = await within(sidebar).findByRole("button", { name: "Try again" });
    expect(within(sidebar).getByText("More playlists could not be loaded.")).toBeInTheDocument();
    expect(within(sidebar).getAllByRole("link")).toHaveLength(2);

    answerWith({ id: "b", name: "Last" });
    await user.click(retry);

    expect(await within(sidebar).findByRole("link", { name: /^Last/ })).toBeInTheDocument();
    expect(within(sidebar).getAllByRole("link")).toHaveLength(3);
    expect(within(sidebar).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});

describe("the home page", () => {
  const invitation = "Select a playlist in your library, or search for tracks.";

  it("invites the user to select a playlist or search", async () => {
    renderWithProviders(undefined);

    expect(await screen.findByText(invitation)).toBeInTheDocument();
  });

  it("does not when there is a search", async () => {
    renderWithProviders(undefined, { url: "/?q=ada" });

    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByText(invitation)).not.toBeInTheDocument();
  });
});
