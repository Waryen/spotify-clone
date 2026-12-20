import { createFileRoute } from "@tanstack/react-router";

const HomePage = () => <h1>Spotify Clone</h1>;

export const Route = createFileRoute("/")({
  component: HomePage
});
