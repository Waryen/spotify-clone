import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { toast } from "sonner";

import { Button, Dialog, Input, Toaster } from "@/ui";

const Example = ({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) => {
  const [open, setOpen] = useState(false);
  const changeOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}>New playlist</Button>
      <Dialog
        open={open}
        onOpenChange={changeOpen}
        title="Create a playlist"
        description="Give it a name."
      >
        <Input aria-label="Name" />
      </Dialog>
    </>
  );
};

const openWithKeyboard = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.tab();
  await user.keyboard("{Enter}");
  return screen.findByRole("dialog");
};

describe("Dialog", () => {
  afterEach(() => {
    act(() => void toast.dismiss());
    vi.unstubAllGlobals();
  });

  it("is named and described by its title and description", async () => {
    render(<Example />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const dialog = await openWithKeyboard(userEvent.setup());

    expect(dialog).toHaveAccessibleName("Create a playlist");
    expect(dialog).toHaveAccessibleDescription("Give it a name.");
  });

  it("has no dangling description when none is given", () => {
    render(
      <Dialog open onOpenChange={vi.fn()} title="Delete the playlist?">
        <Button>Delete</Button>
      </Dialog>
    );

    expect(screen.getByRole("dialog")).not.toHaveAttribute("aria-describedby");
  });

  it("takes the focus and keeps it inside while open", async () => {
    const user = userEvent.setup();
    render(<Example />);

    const dialog = await openWithKeyboard(user);
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    for (let i = 0; i < 4; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it("closes with Escape and gives the focus back to what opened it", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Example onOpenChange={onOpenChange} />);
    await openWithKeyboard(user);

    await user.keyboard("{Escape}");

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New playlist" })).toHaveFocus();
  });

  it("closes with its close button", async () => {
    const user = userEvent.setup();
    render(<Example />);
    await openWithKeyboard(user);

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes with a click outside, but stays open when a toast is clicked", async () => {
    // jsdom has no matchMedia, which sonner reads to follow the system theme.
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn() }));
    const user = userEvent.setup();
    render(
      <>
        <Example />
        <Toaster />
      </>
    );
    const dialog = await openWithKeyboard(user);
    const overlay = dialog.previousElementSibling as Element;
    act(() => void toast.error("Could not create the playlist"));

    await user.click(await screen.findByText("Could not create the playlist"));
    expect(dialog).toBeInTheDocument();

    await user.click(overlay);
    expect(dialog).not.toBeInTheDocument();
  });
});
