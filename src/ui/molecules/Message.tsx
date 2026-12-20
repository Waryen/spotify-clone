import { ComponentProps, ReactNode } from "react";

export type MessageProps = Pick<ComponentProps<"div">, "role"> & {
  title: string;
  description: string;
  /** What the user can do about it. */
  action?: ReactNode;
};

/** Takes the place of a page that has nothing to show, or cannot be shown. */
export const Message = ({ title, description, action, role }: MessageProps) => (
  <div role={role} className="flex flex-col items-center gap-4 py-16 text-center">
    <h1>{title}</h1>
    <p className="text-muted-foreground">{description}</p>
    {action}
  </div>
);
