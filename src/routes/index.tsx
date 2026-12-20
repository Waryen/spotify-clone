import { createFileRoute } from "@tanstack/react-router";

import { Message } from "@/ui";

import { SearchResults } from "./-SearchResults";

const HomePage = () => {
  const { q } = Route.useSearch();

  if (q) return <SearchResults query={q} />;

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
