import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";

import { Toaster } from "@/ui";

describe("Toaster", () => {
  beforeEach(() => {
    // jsdom has no matchMedia, which sonner reads to follow the system theme.
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn() }));
  });

  afterEach(() => {
    act(() => void toast.dismiss());
    vi.unstubAllGlobals();
  });

  it("announces toasts in a live region", async () => {
    render(<Toaster />);

    act(() => void toast.success("Playlist created"));

    const region = screen.getByRole("region", { name: /notifications/i });
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(await within(region).findByText("Playlist created")).toBeInTheDocument();
  });

  it("moves the focus to the toasts with its keyboard shortcut", async () => {
    const user = userEvent.setup();
    render(<Toaster />);
    act(() => void toast.error("Could not create the playlist"));
    await screen.findByText("Could not create the playlist");

    await user.keyboard("{Alt>}[KeyT]{/Alt}");

    expect(screen.getByRole("list")).toHaveFocus();
  });

  it.each(["light", "dark"] as const)("shows the toasts in the %s theme", async (theme) => {
    render(<Toaster theme={theme} />);

    act(() => void toast.success("Playlist created"));

    await screen.findByText("Playlist created");
    expect(screen.getByRole("list")).toHaveAttribute("data-sonner-theme", theme);
  });
});
