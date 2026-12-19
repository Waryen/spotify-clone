import { X } from "lucide-react";
import { Dialog as RadixDialog } from "radix-ui";
import { ReactNode, useRef } from "react";

import { Button } from "../atoms/Button";

export type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
};

export const Dialog = ({ open, onOpenChange, title, description, children }: DialogProps) => {
  // Radix only gives the focus back to its own trigger, which a controlled dialog does not have.
  const opener = useRef<HTMLElement | null>(null);

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 bg-overlay" />
        <RadixDialog.Content
          className="fixed top-1/2 left-1/2 flex max-h-[calc(100dvh---spacing(8))] w-[calc(100%---spacing(8))] max-w-md -translate-1/2 flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-surface p-6 text-foreground shadow-lg outline-none"
          onOpenAutoFocus={() => {
            opener.current = document.activeElement as HTMLElement | null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
          onInteractOutside={(event) => {
            // Toasts are shown above the dialog: using one must not close it.
            const target = event.detail.originalEvent.target;
            if (target instanceof Element && target.closest("[data-sonner-toaster]")) {
              event.preventDefault();
            }
          }}
          // Radix warns about a missing description unless it is explicitly undefined.
          {...(!description && { "aria-describedby": undefined })}
        >
          <div className="flex flex-col gap-1 pr-10">
            <RadixDialog.Title className="text-lg font-bold">{title}</RadixDialog.Title>
            {description && (
              <RadixDialog.Description className="text-sm text-muted-foreground">
                {description}
              </RadixDialog.Description>
            )}
          </div>
          {children}
          {/* Last in the DOM, so that the content gets the initial focus. */}
          <RadixDialog.Close asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close"
              className="absolute top-4 right-4"
            >
              <X aria-hidden="true" className="size-5" />
            </Button>
          </RadixDialog.Close>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
};
