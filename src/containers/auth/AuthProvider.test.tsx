import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";

import { mockSpotify } from "@/services/spotify/testUtils";
import { setupStore } from "@/store/store";

import { AuthProvider } from ".";

const renderApp = () =>
  render(
    <Provider store={setupStore()}>
      <AuthProvider>
        <p>The app</p>
      </AuthProvider>
    </Provider>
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
    mockSpotify(() => ({ data: { id: "user-1", display_name: "Ada" } }));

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
