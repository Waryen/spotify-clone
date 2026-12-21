import { ReactNode } from "react";

export type PageTitleProps = {
  title: string;
  /** A line under the title, e.g. what the page is about. */
  description?: ReactNode;
  /** What is going on, e.g. a loading, which screen readers announce. */
  status?: string;
  /** What the user can do about the description. */
  action?: ReactNode;
};

/** The title of a page, with a line under it. */
export const PageTitle = ({ title, description, status, action }: PageTitleProps) => (
  <div className="flex flex-col items-start gap-2">
    <h1>{title}</h1>
    {description && <p className="text-sm wrap-anywhere text-muted-foreground">{description}</p>}
    {status && (
      <p role="status" className="text-sm wrap-anywhere text-muted-foreground">
        {status}
      </p>
    )}
    {action}
  </div>
);
