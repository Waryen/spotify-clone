import { ReactNode } from "react";

export type HighlightProps = { children: ReactNode };

/** Brings out a part of a text, e.g. a name. */
export const Highlight = ({ children }: HighlightProps) => (
  <strong className="font-semibold text-primary">{children}</strong>
);
