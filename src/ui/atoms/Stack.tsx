import { ReactNode } from "react";

export type StackProps = { children: ReactNode };

/** The sections of a page, one above the other. */
export const Stack = ({ children }: StackProps) => (
  <div className="flex flex-col gap-8">{children}</div>
);
