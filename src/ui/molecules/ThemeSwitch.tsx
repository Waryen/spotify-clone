import { Check, Monitor, Moon, Sun } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import { Button } from "../atoms/Button";

export type ThemeSwitchValue = "light" | "dark" | "system";

export type ThemeSwitchProps = {
  /** The current choice. `system` follows the theme of the operating system. */
  value: ThemeSwitchValue;
  onValueChange: (value: ThemeSwitchValue) => void;
};

const options = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor }
] as const;

const isValue = (value: string): value is ThemeSwitchValue =>
  options.some((option) => option.value === value);

/** A menu to choose the light or dark theme, or to follow the system. It shows the current one. */
export const ThemeSwitch = ({ value, onValueChange }: ThemeSwitchProps) => {
  const current = options.find((option) => option.value === value) ?? options[2];
  const label = `Theme: ${current.label}`;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} title={label}>
          <current.Icon aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 flex min-w-36 flex-col rounded-md border border-border bg-surface p-1 text-foreground shadow-lg"
        >
          <DropdownMenu.RadioGroup
            value={value}
            onValueChange={(choice) => isValue(choice) && onValueChange(choice)}
          >
            {options.map(({ value, label, Icon }) => (
              <DropdownMenu.RadioItem
                key={value}
                value={value}
                className="flex cursor-pointer items-center gap-2 rounded-sm py-2 pr-8 pl-2 text-sm outline-none select-none data-highlighted:bg-muted"
              >
                <Icon aria-hidden="true" className="size-4" />
                {label}
                <DropdownMenu.ItemIndicator className="ml-auto">
                  <Check aria-hidden="true" className="size-4" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
};
