import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";

import { setTheme } from "./containers/theme/theme";
import { createAppRouter } from "./router";
import { setupStore } from "./store/store";
import { renderWithProviders } from "./testing/renderWithProviders";

const renderAt = async (url: string) => {
  const view = renderWithProviders(undefined, { url });
  await screen.findByRole("main");
  return view;
};

/** The validated search params the current page receives. */
const searchOf = (router: ReturnType<typeof createAppRouter>) =>
  router.state.matches.at(-1)?.search;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("search params", () => {
  it.each([
    ["/?q=ada", { q: "ada" }],
    // They look like a number and a boolean, but they are text.
    ["/?q=1999", { q: "1999" }],
    ["/?q=true", { q: "true" }],
    ["/playlists/p1?q=ada&sort=artist&order=desc", { q: "ada", sort: "artist", order: "desc" }],
    ["/playlists/p1?sort=duration", { sort: "duration", order: "asc" }]
  ])("accepts %s", async (url, expected) => {
    const { router, history } = await renderAt(url);

    expect(searchOf(router)).toEqual(expected);
    expect(history.location.href).toBe(url);
  });

  it.each([
    ["/?q=", "/"],
    ["/?q=%20%20", "/"],
    ["/playlists/p1?sort=mood&order=up", "/playlists/p1"],
    ["/playlists/p1?sort=mood&order=desc", "/playlists/p1?order=desc"],
    ["/playlists/p1?sort=title&order=asc", "/playlists/p1?sort=title"]
  ])("ignores the invalid, empty and default values of %s", async (url, cleanUrl) => {
    const { history } = await renderAt(url);

    expect(await screen.findByRole("heading", { level: 1 })).not.toHaveTextContent(
      /wrong|not found/i
    );
    await vi.waitFor(() => expect(history.location.href).toBe(cleanUrl));
  });
});

describe("the search field", () => {
  it("shows and changes the query of the URL, and keeps the playlist and its sorting", async () => {
    const user = userEvent.setup();
    const { history } = await renderAt("/playlists/p1?q=ada&sort=title");
    const field = screen.getByRole("searchbox", { name: "Search for tracks" });
    expect(field).toHaveValue("ada");

    await user.clear(field);
    await user.type(field, "1999 & more{Enter}");
    await vi.waitFor(() =>
      expect(history.location.href).toBe("/playlists/p1?q=1999+%26+more&sort=title")
    );

    await user.clear(field);
    await user.type(field, "{Enter}");
    await vi.waitFor(() => expect(history.location.href).toBe("/playlists/p1?sort=title"));
  });

  it("leaves the 404 page", async () => {
    const user = userEvent.setup();
    const { history } = await renderAt("/nowhere");

    await user.type(screen.getByRole("searchbox"), "ada{Enter}");

    await vi.waitFor(() => expect(history.location.href).toBe("/?q=ada"));
  });
});

describe("the error page", () => {
  it("replaces only the page that failed, and tries again", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createAppRouter(history);
    let isBroken = true;
    const Page = () => {
      if (isBroken) throw new Error("secret details");
      return <h1>Fixed</h1>;
    };
    router.routesById["/"].update({ component: Page });

    render(
      <Provider store={setupStore(undefined, history)}>
        <RouterProvider router={router} />
      </Provider>
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong");
    expect(alert).not.toHaveTextContent("secret details");
    expect(screen.getByRole("complementary", { name: "Your Library" })).toBeInTheDocument();

    isBroken = false;
    await act(() => user.click(screen.getByRole("button", { name: "Try again" })));

    expect(await screen.findByRole("heading", { name: "Fixed" })).toBeInTheDocument();
  });
});

describe("the theme switch", () => {
  afterEach(() => {
    // The choice is kept in memory too: the app follows the system again.
    act(() => setTheme("system"));
  });

  it("is in the top bar of every page and switches the whole app", async () => {
    const user = userEvent.setup();
    await renderAt("/playlists/p1");

    await user.click(screen.getByRole("button", { name: "Theme: System" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Dark" }));

    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(screen.getByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();
  });
});
