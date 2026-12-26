import {
  createRootRoute,
  Link,
  Outlet,
  useChildMatches,
  useNavigate,
  useParams
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { House, LibraryIcon, Monitor, Moon, Plus, Sun } from "lucide-react";
import { z } from "zod";

import { useUser } from "@/containers/auth";
import { useCreatePlaylist } from "@/containers/playlists";
import { useTheme } from "@/containers/theme";
import { AppShell, Avatar, Button, Menu, SearchField } from "@/ui";

import { Library } from "./-Library";
import { PlaylistDetailsDialog } from "./-PlaylistDetailsDialog";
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

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor }
] as const;

const ThemeSwitch = () => {
  const [theme, setTheme] = useTheme();
  const current = THEMES.find(({ value }) => value === theme);
  return (
    <Menu
      label={`Theme: ${current?.label}`}
      items={THEMES.map(({ value, ...item }) => ({
        ...item,
        checked: value === theme,
        onSelect: () => setTheme(value)
      }))}
    />
  );
};

const RootLayout = () => {
  const { q = "" } = Route.useSearch();
  const { playlistId } = useParams({ strict: false });
  const navigate = useNavigate();
  const createPlaylist = useCreatePlaylist();
  const user = useUser();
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
        settings={<ThemeSwitch />}
        user={user && <Avatar name={user.name} imageUrl={user.imageUrl} />}
        sidebarIcon={LibraryIcon}
        sidebarTitle="Your Library"
        sidebarAction={
          <PlaylistDetailsDialog
            title="Create playlist"
            icon={Plus}
            label="Create"
            submitLabel="Create"
            onSubmit={createPlaylist}
          />
        }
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
