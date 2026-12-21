import {
  createRootRoute,
  Link,
  Outlet,
  useChildMatches,
  useNavigate,
  useParams
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { House } from "lucide-react";
import { z } from "zod";

import { useTheme } from "@/containers/theme";
import { AppShell, Button, SearchField, ThemeSwitch } from "@/ui";

import { CreatePlaylist } from "./-CreatePlaylist";
import { Library } from "./-Library";
import { SearchResults } from "./-SearchResults";

/** The search every page has. An empty one means no search. */
const searchSchema = z.object({
  q: z
    .string()
    .trim()
    .transform((query) => query || undefined)
    .optional()
    .catch(undefined)
});

const RootLayout = () => {
  const { q = "" } = Route.useSearch();
  const { playlistId } = useParams({ strict: false });
  const navigate = useNavigate();
  const [theme, setTheme] = useTheme();
  // A URL that matches no page shows that it does not exist, search or not.
  const isPage = useChildMatches({ select: (matches) => matches.length > 0 });

  const search = (text: string) => {
    const query = text.trim() || undefined;
    if (playlistId) {
      // The playlist stays selected: it is where the results are added.
      void navigate({
        to: "/playlists/$playlistId",
        params: { playlistId },
        search: (previous) => ({ ...previous, q: query })
      });
    } else {
      void navigate({ to: "/", search: { q: query } });
    }
  };

  return (
    <>
      <AppShell
        brand="Spotify Clone"
        home={
          <Button asChild variant="secondary" size="icon">
            <Link to="/" aria-label="Home">
              <House aria-hidden="true" />
            </Link>
          </Button>
        }
        search={<SearchField label="Search for tracks" value={q} onSearch={search} />}
        settings={<ThemeSwitch value={theme} onValueChange={setTheme} />}
        sidebarTitle="Your Library"
        sidebarAction={<CreatePlaylist />}
        sidebar={<Library />}
      >
        {/* Here, not in each page, so that the results stay when a playlist is selected. */}
        {q && isPage ? <SearchResults query={q} playlistId={playlistId} /> : <Outlet />}
      </AppShell>
      {/* Renders nothing in production. */}
      <TanStackRouterDevtools />
    </>
  );
};

export const Route = createRootRoute({
  validateSearch: searchSchema,
  component: RootLayout
});
