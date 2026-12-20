import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";

const DEFAULT_ORDER = "asc";

/** Without `sort`, the tracks keep the order of the playlist. */
const searchSchema = z.object({
  sort: z.enum(["title", "artist", "album", "duration"]).optional().catch(undefined),
  order: z.enum(["asc", "desc"]).default(DEFAULT_ORDER).catch(DEFAULT_ORDER)
});

const PlaylistPage = () => <h1>Playlist</h1>;

export const Route = createFileRoute("/playlists/$playlistId")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ order: DEFAULT_ORDER })] },
  component: PlaylistPage
});
