import { Slot } from "radix-ui";
import { ReactElement } from "react";

import { Cover } from "../atoms/Cover";

export type MediaLinkProps = {
  title: string;
  subtitle: string;
  imageUrl?: string;
  /** An empty link, which gets the content. Its `aria-current` marks it as the current one. */
  children: ReactElement;
};

/** A link to a playlist, with its cover. */
export const MediaLink = ({ title, subtitle, imageUrl, children }: MediaLinkProps) => (
  <Slot.Root className="group flex items-center gap-3 rounded-md p-2 -outline-offset-2 outline-ring transition-colors hover:bg-muted focus-visible:outline-2 aria-[current=page]:bg-muted">
    <Cover imageUrl={imageUrl} />
    <div className="min-w-0">
      <p className="truncate font-semibold group-aria-[current=page]:text-primary">{title}</p>
      <p className="truncate text-sm text-muted-foreground">{subtitle}</p>
    </div>
    <Slot.Slottable>{children}</Slot.Slottable>
  </Slot.Root>
);
