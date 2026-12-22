import type { ReactNode } from "react";

/** The sections of a page, one above the other. */
export const Stack = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-8">{children}</div>
);
