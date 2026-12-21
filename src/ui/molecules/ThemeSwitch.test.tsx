import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ThemeSwitch } from "@/ui";

describe("ThemeSwitch", () => {
  it("announces the current theme", () => {
    render(<ThemeSwitch value="dark" onValueChange={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Theme: Dark" })).toHaveAttribute(
      "aria-haspopup",
      "menu"
    );
  });

  it("offers each theme with the current one checked, from the keyboard", async () => {
    const user = userEvent.setup();
    render(<ThemeSwitch value="system" onValueChange={vi.fn()} />);

    await user.tab();
    await user.keyboard("{Enter}");

    const menu = await screen.findByRole("menu", { name: "Theme: System" });
    expect(menu).toBeInTheDocument();
    const options = screen.getAllByRole("menuitemradio");
    expect(options.map((option) => option.textContent)).toEqual(["Light", "Dark", "System"]);
    expect(screen.getByRole("menuitemradio", { name: "System" })).toBeChecked();
    expect(screen.getByRole("menuitemradio", { name: "Dark" })).not.toBeChecked();
  });

  it("chooses a theme with the keyboard and gives the focus back", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<ThemeSwitch value="system" onValueChange={onValueChange} />);
    const trigger = screen.getByRole("button", { name: "Theme: System" });

    await user.tab();
    await user.keyboard("{Enter}");
    await screen.findByRole("menu");
    await user.keyboard("{ArrowDown}{Enter}");

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("dark");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes with Escape without changing the theme", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<ThemeSwitch value="light" onValueChange={onValueChange} />);

    await user.click(screen.getByRole("button", { name: "Theme: Light" }));
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(onValueChange).not.toHaveBeenCalled();
  });
});
