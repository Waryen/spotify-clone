import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { ComponentProps } from "react";

import { cn } from "../cn";

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap outline-offset-2 outline-ring transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground not-disabled:hover:bg-primary-hover",
        secondary: "bg-muted text-foreground not-disabled:hover:bg-muted-hover",
        ghost: "text-foreground not-disabled:hover:bg-muted",
        destructive:
          "bg-destructive text-destructive-foreground not-disabled:hover:bg-destructive-hover"
      },
      size: {
        sm: "h-8 px-4 text-sm [&_svg]:size-4",
        md: "h-10 px-6 text-base",
        icon: "size-10 [&_svg]:size-5"
      }
    },
    defaultVariants: { variant: "primary", size: "md" }
  }
);

export type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    /** Gives the look of a button to the only child, such as a link, instead of rendering one. */
    asChild?: boolean;
  };

/** An `icon` button has no text: give it an `aria-label`. */
export const Button = ({ variant, size, className, asChild, type, ...props }: ButtonProps) => {
  const Component = asChild ? Slot.Root : "button";
  return (
    <Component
      type={asChild ? type : (type ?? "button")}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
};
