import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Input } from "@/ui";

describe("Input", () => {
  it("is focused through its label and reports what is typed", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <>
        <label htmlFor="name">Name</label>
        <Input id="name" onChange={(event) => onChange(event.target.value)} />
      </>
    );

    await user.click(screen.getByText("Name"));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
    await user.keyboard("Rock");

    expect(onChange).toHaveBeenLastCalledWith("Rock");
  });

  it("is skipped by the keyboard when disabled", async () => {
    const user = userEvent.setup();
    render(<Input aria-label="Name" disabled />);

    await user.tab();

    expect(document.body).toHaveFocus();
  });
});
