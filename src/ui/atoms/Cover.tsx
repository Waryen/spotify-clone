import { Music } from "lucide-react";

export type CoverProps = {
  /** Without it, a placeholder is shown. */
  imageUrl?: string;
};

/** The cover of a playlist. It is decorative: show the name next to it. */
export const Cover = ({ imageUrl }: CoverProps) => (
  <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-muted-hover text-muted-foreground">
    {imageUrl ? (
      <img src={imageUrl} alt="" loading="lazy" className="size-full object-cover" />
    ) : (
      <Music aria-hidden="true" className="size-5" />
    )}
  </div>
);
