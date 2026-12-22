import type { ReactNode } from "react";

type PageTitleProps = {
  title: string;
  /** A line under the title, e.g. what the page is about. */
  description?: ReactNode;
  /** What is going on, e.g. a loading, which screen readers announce. */
  status?: ReactNode;
  /** What the user can do about the description. */
  action?: ReactNode;
};

/** The title of a page, with a line under it. */
export const PageTitle = ({ title, description, status, action }: PageTitleProps) => (
  <div className="flex flex-col items-start gap-2 [&>p]:text-sm [&>p]:wrap-anywhere [&>p]:text-muted-foreground">
    <h1>{title}</h1>
    {description && <p>{description}</p>}
    {status && <p role="status">{status}</p>}
    {action}
  </div>
);
