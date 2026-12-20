import { Link } from "@tanstack/react-router";

import { Button, Message } from "@/ui";

export const NotFoundPage = () => (
  <Message
    title="Page not found"
    description="This page does not exist, or no longer does."
    action={
      <Button asChild>
        <Link to="/">Go to the home page</Link>
      </Button>
    }
  />
);
