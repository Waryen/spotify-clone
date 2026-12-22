import type { ComponentProps } from "react";

import { cn } from "../cn";

const style =
  "w-full rounded-md border border-input bg-background px-3 text-base text-foreground outline-offset-2 outline-ring placeholder:text-muted-foreground focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive";

/** Needs an `aria-label`, or a `Field` around it. Set `aria-invalid` to show an error. */
export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cn(style, "h-10", className)} {...props} />
);

/** An `Input` with several lines. */
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea rows={3} className={cn(style, "resize-none py-2", className)} {...props} />
);
