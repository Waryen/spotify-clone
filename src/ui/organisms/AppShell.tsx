import { ReactNode, useId } from "react";

export type AppShellProps = {
  brand: ReactNode;
  home: ReactNode;
  search: ReactNode;
  /** Settings of the app, such as the theme, at the end of the top bar. */
  settings?: ReactNode;
  sidebarTitle: string;
  /** What the user can do with the content of the sidebar, next to its title. */
  sidebarAction?: ReactNode;
  sidebar?: ReactNode;
  children: ReactNode;
};

/**
 * The frame of every page: a top bar, a sidebar and the main area, which scroll separately. On
 * small screens they are stacked and the page scrolls, with a sidebar short enough to leave the main
 * area in view.
 */
export const AppShell = ({
  brand,
  home,
  search,
  settings,
  sidebarTitle,
  sidebarAction,
  sidebar,
  children
}: AppShellProps) => {
  const sidebarTitleId = useId();

  return (
    <div className="flex min-h-dvh flex-col gap-2 p-2 md:h-dvh">
      <header className="grid grid-cols-[1fr_auto] items-center gap-2 md:grid-cols-[1fr_minmax(0,--spacing(128))_1fr]">
        <div className="px-2 font-bold">{brand}</div>
        <div className="col-span-2 flex items-center gap-2 md:col-span-1">
          {home}
          {search}
        </div>
        <div className="col-start-2 row-start-1 flex items-center justify-end gap-2 md:col-start-3">
          {settings}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-2 md:flex-row">
        <aside
          aria-labelledby={sidebarTitleId}
          className="flex max-h-72 shrink-0 flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-surface p-4 md:max-h-none md:w-72"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id={sidebarTitleId} className="font-bold">
              {sidebarTitle}
            </h2>
            {sidebarAction}
          </div>
          {sidebar}
        </aside>
        <main className="min-w-0 flex-1 overflow-y-auto rounded-lg border border-border bg-surface p-6">
          {children}
        </main>
      </div>
    </div>
  );
};
