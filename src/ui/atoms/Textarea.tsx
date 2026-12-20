import { ComponentProps } from "react";

import { cn } from "../cn";

export type TextareaProps = ComponentProps<"textarea">;

/** A text field with several lines. Like `Input`, it needs a label: see `Field`. */
export const Textarea = ({ className, ...props }: TextareaProps) => (
  <textarea
    rows={3}
    className={cn(
      "w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-base text-foreground outline-offset-2 outline-ring placeholder:text-muted-foreground focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
      className
    )}
    {...props}
  />
);
