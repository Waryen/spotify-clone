import { cva, type VariantProps } from "class-variance-authority";
import { Music } from "lucide-react";

const coverVariants = cva(
  "flex shrink-0 items-center justify-center overflow-hidden bg-muted-hover text-muted-foreground",
  {
    variants: {
      size: {
        sm: "size-10 rounded-sm [&_svg]:size-5",
        md: "size-12 rounded-sm [&_svg]:size-5",
        lg: "size-36 rounded-md [&_svg]:size-12"
      }
    },
    defaultVariants: { size: "md" }
  }
);

export type CoverProps = VariantProps<typeof coverVariants> & {
  /** Without it, a placeholder is shown. */
  imageUrl?: string;
};

/** The cover of a playlist or a track. It is decorative: show the name next to it. */
export const Cover = ({ imageUrl, size }: CoverProps) => (
  <div className={coverVariants({ size })}>
    {imageUrl ? (
      <img src={imageUrl} alt="" loading="lazy" className="size-full object-cover" />
    ) : (
      <Music aria-hidden="true" />
    )}
  </div>
);
