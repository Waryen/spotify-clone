import { ComponentProps } from "react";

import { cn } from "../cn";

export type InputProps = ComponentProps<"input">;

/** Needs a `<label>` or an `aria-label`. Set `aria-invalid` to show an error. */
export const Input = ({ className, ...props }: InputProps) => (
  <input
    className={cn(
      "h-10 w-full rounded-md border border-input bg-background px-3 text-base text-foreground outline-offset-2 outline-ring placeholder:text-muted-foreground focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
      className
    )}
    {...props}
  />
);
