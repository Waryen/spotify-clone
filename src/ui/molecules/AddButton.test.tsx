import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AddButton } from "@/ui";

describe("AddButton", () => {
  it("names what it adds, and is pressed with the keyboard", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<AddButton itemName="First track" isAdded={false} onAdd={onAdd} />);

    await user.tab();
    const button = screen.getByRole("button", { name: "Add First track" });
    expect(button).toHaveFocus();
    expect(button).toHaveTextContent(/^Add$/);
    await user.keyboard("{Enter}");

    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("shows that the item is added in place of the button", () => {
    render(<AddButton itemName="First track" isAdded onAdd={vi.fn()} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Added")).toBeInTheDocument();
  });

  it("keeps the focus where the button was once the item is added", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <AddButton itemName="First track" isAdded={false} onAdd={vi.fn()} />
    );
    await user.tab();

    rerender(<AddButton itemName="First track" isAdded onAdd={vi.fn()} />);

    expect(screen.getByText("Added").closest("[tabindex]")).toHaveFocus();
  });

  it("gives the focus back to the button when the item is taken back", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <AddButton itemName="First track" isAdded={false} onAdd={vi.fn()} />
    );
    await user.tab();
    rerender(<AddButton itemName="First track" isAdded onAdd={vi.fn()} />);

    rerender(<AddButton itemName="First track" isAdded={false} onAdd={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Add First track" })).toHaveFocus();
  });

  it("does not take the focus when the item is added by something else", () => {
    const { rerender } = render(
      <AddButton itemName="First track" isAdded={false} onAdd={vi.fn()} />
    );

    rerender(<AddButton itemName="First track" isAdded onAdd={vi.fn()} />);

    expect(document.body).toHaveFocus();
  });

  it("ignores clicks while disabled", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<AddButton itemName="First track" isAdded={false} disabled onAdd={onAdd} />);

    await user.click(screen.getByRole("button", { name: "Add First track" }));

    expect(onAdd).not.toHaveBeenCalled();
  });
});
