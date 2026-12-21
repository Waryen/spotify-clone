import { Check } from "lucide-react";
import { useLayoutEffect, useRef } from "react";

import { Button } from "../atoms/Button";

export type AddButtonProps = {
  /** What the button adds, in its accessible name: "Add <itemName>". */
  itemName: string;
  /** Shows "Added" in place of the button. */
  isAdded: boolean;
  disabled?: boolean;
  onAdd: () => void;
};

/**
 * Adds an item to something, then says that it is added. The focus stays in place: once the item
 * is added, it goes from the button to the text that says so, and back if the item is taken back.
 */
export const AddButton = ({ itemName, isAdded, disabled, onAdd }: AddButtonProps) => {
  // The element that replaces the focused one takes the focus.
  const hasFocus = useRef(false);
  const addedRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusHandlers = {
    onFocus: () => void (hasFocus.current = true),
    onBlur: () => void (hasFocus.current = false)
  };

  useLayoutEffect(() => {
    if (hasFocus.current) (isAdded ? addedRef : buttonRef).current?.focus();
  }, [isAdded]);

  if (isAdded) {
    return (
      <span
        ref={addedRef}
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
      ref={buttonRef}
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
