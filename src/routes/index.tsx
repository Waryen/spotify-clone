import { createFileRoute } from "@tanstack/react-router";

import { Message } from "@/ui";

const HomePage = () => {
  const { q } = Route.useSearch();

  if (q) return <h1>Spotify Clone</h1>;

  return (
    <Message
      title="Spotify Clone"
      description="Select a playlist in your library, or search for tracks."
    />
  );
};

export const Route = createFileRoute("/")({
  component: HomePage
});
