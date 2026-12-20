import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { SearchField } from "@/ui";

describe("SearchField", () => {
  it("searches for the typed text with the Enter key, and keeps the focus", async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(<SearchField label="Search for tracks" value="" onSearch={onSearch} />);

    await user.tab();
    await user.keyboard("daft punk");
    expect(onSearch).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");

    expect(onSearch).toHaveBeenCalledExactlyOnceWith("daft punk");
    expect(screen.getByRole("searchbox", { name: "Search for tracks" })).toHaveFocus();
  });

  it("shows the new value when it changes from outside", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SearchField label="Search" value="first" onSearch={vi.fn()} />);
    await user.type(screen.getByRole("searchbox"), " draft");

    rerender(<SearchField label="Search" value="second" onSearch={vi.fn()} />);

    expect(screen.getByRole("searchbox")).toHaveValue("second");
  });
});
