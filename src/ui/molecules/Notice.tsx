import type { ReactNode } from "react";

type NoticeProps = {
  role?: "alert";
  children: ReactNode;
  /** What the user can do about it. */
  action?: ReactNode;
};

/** Takes the place of a part of a page that has nothing to show. For a whole page, see `Message`. */
export const Notice = ({ children, action, role }: NoticeProps) => (
  <div role={role} className="flex flex-col items-start gap-4 text-sm text-muted-foreground">
    <p className="wrap-anywhere">{children}</p>
    {action}
  </div>
);
