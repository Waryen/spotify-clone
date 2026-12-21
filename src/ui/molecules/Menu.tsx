import { Ellipsis, type LucideIcon } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import { Button } from "../atoms/Button";

export type MenuItem = {
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
  /** The keys that do the same outside the menu, as `aria-keyshortcuts` gives them. */
  shortcut?: string;
  onSelect: () => void;
};

export type MenuProps = {
  /** The name of the button that opens it, read by screen readers. */
  label: string;
  items: MenuItem[];
  /**
   * Called when the menu closes, before the focus goes back to its button. Return `true` to keep
   * the focus where it is, e.g. once an item has given it to another element.
   */
  onClose?: () => boolean | void;
};

/** A button that opens a list of actions, used with the mouse or the keyboard. */
export const Menu = ({ label, items, onClose }: MenuProps) => (
  <DropdownMenu.Root>
    <DropdownMenu.Trigger asChild>
      <Button variant="ghost" size="icon" aria-label={label} className="size-8 [&_svg]:size-4">
        <Ellipsis aria-hidden="true" />
      </Button>
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align="end"
        sideOffset={4}
        className="z-50 flex min-w-40 flex-col rounded-md border border-border bg-surface p-1 text-sm text-foreground shadow-lg"
        onCloseAutoFocus={(event) => {
          if (onClose?.()) event.preventDefault();
        }}
      >
        {items.map(({ label, icon: Icon, disabled, shortcut, onSelect }) => (
          <DropdownMenu.Item
            key={label}
            disabled={disabled}
            aria-keyshortcuts={shortcut}
            onSelect={onSelect}
            className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-50 data-highlighted:bg-muted"
          >
            {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
            {label}
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
);
