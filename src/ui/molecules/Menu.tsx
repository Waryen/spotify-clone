import { Check, Ellipsis, type LucideIcon } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import { Button } from "../atoms/Button";
import { cn } from "../cn";

type MenuItem = {
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
  /** The keys that do the same outside the menu, as `aria-keyshortcuts` gives them. */
  shortcut?: string;
  /** Makes the item one of several choices, and tells whether it is the current one. */
  checked?: boolean;
  onSelect: () => void;
};

type MenuProps = {
  /** The name of the button that opens it, read by screen readers. */
  label: string;
  items: MenuItem[];
};

/**
 * A button that opens a list of actions, or of choices: its icon is then the one of the current
 * choice.
 */
export const Menu = ({ label, items }: MenuProps) => {
  const current = items.find(({ checked }) => checked);
  const Icon = current?.icon ?? Ellipsis;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          title={current && label}
          className={cn(!current && "size-8 [&_svg]:size-4")}
        >
          <Icon aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className={cn(
            "z-50 flex min-w-40 flex-col rounded-md border border-border bg-surface p-1 text-sm text-foreground shadow-lg",
            current && "min-w-36"
          )}
        >
          {items.map(({ label, icon: Icon, disabled, shortcut, checked, onSelect }) => (
            <DropdownMenu.Item
              key={label}
              disabled={disabled}
              aria-keyshortcuts={shortcut}
              {...(checked !== undefined && { role: "menuitemradio", "aria-checked": checked })}
              onSelect={onSelect}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-50 data-highlighted:bg-muted [&_svg]:size-4 [&_svg]:shrink-0",
                current && "py-2 pr-8"
              )}
            >
              <Icon aria-hidden="true" />
              {label}
              {checked && <Check aria-hidden="true" className="ml-auto" />}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
};
