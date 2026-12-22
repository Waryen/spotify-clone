import type { ReactNode } from "react";

/** Brings out a part of a text, e.g. a name. */
export const Highlight = ({ children }: { children: ReactNode }) => (
  <strong className="font-semibold text-primary">{children}</strong>
);
