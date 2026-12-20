import { screen } from "@testing-library/react";

import { renderWithProviders } from "@/testing/renderWithProviders";

import { AuthProvider } from ".";

const renderApp = () =>
  renderWithProviders(
    <AuthProvider>
      <p>The app</p>
    </AuthProvider>
  );

afterEach(() => {
  localStorage.clear();
  vi.unstubAllEnvs();
});

describe("AuthProvider", () => {
  it("shows the app once the user is logged in", async () => {
    localStorage.setItem("access_token", "token");
    localStorage.setItem("refresh_token", "refresh");
    localStorage.setItem("expires_at", String(Date.now() / 1000 + 3600));

    renderApp();

    expect(screen.queryByText("The app")).not.toBeInTheDocument();
    expect(await screen.findByText("The app")).toBeInTheDocument();
  });

  it("explains a missing client ID", async () => {
    vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "");

    renderApp();

    expect(await screen.findByRole("alert")).toHaveTextContent("VITE_SPOTIFY_CLIENT_ID");
    expect(screen.queryByText("The app")).not.toBeInTheDocument();
  });
});
