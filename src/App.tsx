import { RouterProvider } from "@tanstack/react-router";

import { useSession } from "./containers/auth";
import { useTheme } from "./containers/theme";
import type { AppRouter } from "./router";
import { Toaster } from "./ui";

/** Shows the pages once the user is logged in. */
export const App = ({ router }: { router: AppRouter }) => {
  const { status, error } = useSession();
  const [theme] = useTheme();

  return (
    <>
      {status === "success" && <RouterProvider router={router} />}
      {status === "error" && <p role="alert">Authentication failed. {error}</p>}
      <Toaster theme={theme} />
    </>
  );
};
