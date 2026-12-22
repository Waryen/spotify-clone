import { Check } from "lucide-react";
import { useLayoutEffect, useRef } from "react";

import { Button } from "../atoms/Button";

type AddButtonProps = {
  /** What the button adds, in its accessible name: "Add <itemName>". */
  itemName: string;
  /** Shows "Added" in place of the button. */
  isAdded: boolean;
  disabled: boolean;
  onAdd: () => void;
};

/**
 * Adds an item to something, then says that it is added. The focus stays in place: once the item
 * is added, it goes from the button to the text that says so, and back if the item is taken back.
 */
export const AddButton = ({ itemName, isAdded, disabled, onAdd }: AddButtonProps) => {
  const hasFocus = useRef(false);
  // The element shown now: when it replaces the focused one, it takes the focus.
  const shown = useRef<HTMLElement>(null);
  const focusHandlers = {
    onFocus: () => void (hasFocus.current = true),
    onBlur: () => void (hasFocus.current = false)
  };

  useLayoutEffect(() => {
    if (hasFocus.current) shown.current?.focus();
  }, [isAdded]);

  if (isAdded) {
    return (
      <span
        ref={shown}
        tabIndex={-1}
        className="inline-flex h-8 items-center gap-1 rounded-full text-sm font-semibold text-primary outline-offset-2 outline-ring focus-visible:outline-2 [&_svg]:size-4"
        {...focusHandlers}
      >
        <Check aria-hidden="true" />
        Added
      </span>
    );
  }
  return (
    <Button
      ref={(button) => void (shown.current = button)}
      variant="secondary"
      size="sm"
      aria-label={`Add ${itemName}`}
      disabled={disabled}
      onClick={onAdd}
      {...focusHandlers}
    >
      Add
    </Button>
  );
};
