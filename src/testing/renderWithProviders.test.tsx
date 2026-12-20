import { Link, useNavigate } from "@tanstack/react-router";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { useAppSelector } from "@/store/toolkit";
import { RequestStatus } from "@/types/requests";

import { renderWithProviders } from "./renderWithProviders";

const Greeting = () => {
  const name = useAppSelector((state) => state.authentication.user?.name);
  const navigate = useNavigate();
  return (
    <>
      <p>Hello {name}</p>
      <Link to="/">Home</Link>
      <button onClick={() => void navigate({ to: "/", search: { q: "ada" } })}>Search</button>
    </>
  );
};

describe("renderWithProviders", () => {
  it("gives a component the store and the router", async () => {
    const user = userEvent.setup();
    const { store, history } = renderWithProviders(<Greeting />, {
      url: "/playlists/p1",
      preloadedState: {
        authentication: { status: RequestStatus.SUCCESS, user: { id: "user-1", name: "Ada" } }
      }
    });

    expect(screen.getByText("Hello Ada")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(store.getState().authentication.status).toBe(RequestStatus.SUCCESS);
    expect(history.location.href).toBe("/playlists/p1");

    await user.click(screen.getByRole("button", { name: "Search" }));
    await vi.waitFor(() => expect(history.location.href).toBe("/?q=ada"));
  });

  it("renders the page of the URL when no component is given", async () => {
    renderWithProviders(undefined, { url: "/playlists/p1" });

    expect(await screen.findByRole("heading", { level: 1, name: "Playlist" })).toBeInTheDocument();
  });
});
