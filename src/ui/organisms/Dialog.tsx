import { X } from "lucide-react";
import { Dialog as RadixDialog } from "radix-ui";
import type { ReactNode } from "react";

import { Button } from "../atoms/Button";

type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button that opens it, which gets the focus back once it closes. */
  trigger: ReactNode;
  title: string;
  /** Only exists while the dialog is open. */
  children: ReactNode;
};

export const Dialog = ({ open, onOpenChange, trigger, title, children }: DialogProps) => (
  <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
    <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>
    <RadixDialog.Portal>
      <RadixDialog.Overlay className="fixed inset-0 bg-overlay" />
      <RadixDialog.Content
        className="fixed top-1/2 left-1/2 flex max-h-[calc(100dvh---spacing(8))] w-[calc(100%---spacing(8))] max-w-md -translate-1/2 flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-surface p-6 text-foreground shadow-lg outline-none"
        // Radix warns about a missing description unless it is explicitly undefined.
        aria-describedby={undefined}
        onInteractOutside={(event) => {
          // Toasts are shown above the dialog: using one must not close it.
          const target = event.detail.originalEvent.target as Element;
          if (target.closest("[data-sonner-toaster]")) event.preventDefault();
        }}
      >
        <RadixDialog.Title className="pr-10 text-lg font-bold">{title}</RadixDialog.Title>
        {children}
        {/* Last in the DOM, so that the content gets the initial focus. */}
        <RadixDialog.Close asChild>
          <Button variant="ghost" size="icon" aria-label="Close" className="absolute top-4 right-4">
            <X aria-hidden="true" />
          </Button>
        </RadixDialog.Close>
      </RadixDialog.Content>
    </RadixDialog.Portal>
  </RadixDialog.Root>
);
