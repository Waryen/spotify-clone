import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Button } from "@/ui";

describe("Button", () => {
  it.each(["{Enter}", " "])("is reached with Tab and pressed with the key '%s'", async (key) => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Create</Button>);

    await user.tab();
    expect(screen.getByRole("button", { name: "Create" })).toHaveFocus();
    await user.keyboard(key);

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("is skipped by the keyboard and ignores clicks when disabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Create
      </Button>
    );

    await user.tab();
    expect(document.body).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it("does not submit a form unless asked to", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Cancel</Button>
        <Button type="submit">Save</Button>
      </form>
    );

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});
