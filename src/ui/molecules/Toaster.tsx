import { CircleAlert, CircleCheck } from "lucide-react";
import type { CSSProperties } from "react";
import { Toaster as Sonner } from "sonner";

// Sonner is styled through its own CSS variables.
const style = {
  // An open dialog blocks the pointer on the rest of the page.
  pointerEvents: "auto",
  "--normal-bg": "var(--color-surface)",
  "--normal-text": "var(--color-foreground)",
  "--normal-border": "var(--color-border)",
  "--border-radius": "var(--radius-md)"
} as CSSProperties;

// Sonner's own focus ring is invisible on a dark background. Its CSS is not in a cascade layer, so
// only important utilities override it.
const toast =
  "focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-ring!";

/** Shows the toasts sent with sonner's `toast()`. Render it once, at the root of the app. */
export const Toaster = ({ theme }: { theme: "light" | "dark" | "system" }) => (
  <Sonner
    theme={theme}
    style={style}
    toastOptions={{ classNames: { toast } }}
    icons={{
      success: <CircleCheck className="size-4 text-primary" />,
      error: <CircleAlert className="size-4 text-destructive" />
    }}
  />
);
