import { Music } from "lucide-react";

const sizes = {
  sm: "size-10 rounded-sm [&_svg]:size-5",
  md: "size-12 rounded-sm [&_svg]:size-5",
  lg: "size-36 rounded-md [&_svg]:size-12"
};

type CoverProps = {
  /** Without it, a placeholder is shown. */
  imageUrl?: string;
  size?: keyof typeof sizes;
};

/** The cover of a playlist or a track. It is decorative: show the name next to it. */
export const Cover = ({ imageUrl, size = "md" }: CoverProps) => (
  <div
    className={`flex shrink-0 items-center justify-center overflow-hidden bg-muted-hover text-muted-foreground ${sizes[size]}`}
  >
    {imageUrl ? (
      <img src={imageUrl} alt="" loading="lazy" className="size-full object-cover" />
    ) : (
      <Music aria-hidden="true" />
    )}
  </div>
);
