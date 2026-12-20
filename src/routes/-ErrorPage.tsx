import { useRouter } from "@tanstack/react-router";

import { Button, Message } from "@/ui";

/** Shown instead of a page that failed. React logs the error in the console. */
export const ErrorPage = () => {
  const router = useRouter();

  return (
    <Message
      role="alert"
      title="Something went wrong"
      description="This page could not be shown."
      action={<Button onClick={() => void router.invalidate()}>Try again</Button>}
    />
  );
};
