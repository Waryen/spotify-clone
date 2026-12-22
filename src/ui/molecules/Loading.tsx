import type { ReactNode } from "react";

type LoadingProps = {
  /** Read by screen readers. */
  label: string;
  /** The skeleton of what is loading. */
  children: ReactNode;
};

export const Loading = ({ label, children }: LoadingProps) => (
  <div role="status">
    <span className="sr-only">{label}</span>
    {children}
  </div>
);
