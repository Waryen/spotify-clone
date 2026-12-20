import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Field, Input, Textarea } from "@/ui";

describe("Field", () => {
  it("labels its control, which is valid without an error", async () => {
    const user = userEvent.setup();
    render(
      <Field label="Description">
        <Textarea />
      </Field>
    );
    const control = screen.getByRole("textbox", { name: "Description" });

    await user.click(screen.getByText("Description"));
    await user.keyboard("One{Enter}two");

    expect(control).toHaveValue("One\ntwo");
    expect(control).toBeValid();
    expect(control).not.toHaveAttribute("aria-describedby");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("links its error to its control and announces it", () => {
    render(
      <Field label="Name" error="Enter a name.">
        <Input />
      </Field>
    );
    const control = screen.getByRole("textbox", { name: "Name" });

    expect(control).toBeInvalid();
    expect(control).toHaveAccessibleDescription("Enter a name.");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a name.");
  });
});
