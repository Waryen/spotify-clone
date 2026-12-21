import { createFileRoute } from "@tanstack/react-router";

import { Message } from "@/ui";

const HomePage = () => (
  <Message
    title="Spotify Clone"
    description="Select a playlist in your library, or search for tracks."
  />
);

export const Route = createFileRoute("/")({
  component: HomePage
});
