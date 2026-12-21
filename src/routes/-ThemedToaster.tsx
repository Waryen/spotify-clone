import { useTheme } from "@/containers/theme";
import { Toaster } from "@/ui";

/** The toasts, in the theme the user has chosen. */
export const ThemedToaster = () => {
  const [theme] = useTheme();
  return <Toaster theme={theme} />;
};
