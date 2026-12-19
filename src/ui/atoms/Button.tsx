import { cva, type VariantProps } from "class-variance-authority";
import { ComponentProps } from "react";

import { cn } from "../cn";

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap outline-offset-2 outline-ring transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground enabled:hover:bg-primary-hover",
        secondary: "bg-muted text-foreground enabled:hover:bg-muted-hover",
        ghost: "text-foreground enabled:hover:bg-muted",
        destructive: "bg-destructive text-destructive-foreground enabled:hover:bg-destructive-hover"
      },
      size: {
        sm: "h-8 px-4 text-sm",
        md: "h-10 px-6 text-base",
        icon: "size-10"
      }
    },
    defaultVariants: { variant: "primary", size: "md" }
  }
);

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

/** An `icon` button has no text: give it an `aria-label`. */
export const Button = ({ variant, size, className, type = "button", ...props }: ButtonProps) => (
  <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
);
