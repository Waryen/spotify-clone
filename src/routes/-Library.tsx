import { Link } from "@tanstack/react-router";

import { usePlaylists } from "@/containers/playlists";
import { RequestStatus } from "@/types/requests";
import { Button, MediaLink, MediaNav, MediaNavSkeleton, Notice } from "@/ui";

const formatTrackCount = (count: number) => `${count} ${count === 1 ? "track" : "tracks"}`;

/** The playlists of the user, in the sidebar of every page. */
export const Library = () => {
  const { playlists, status, reload } = usePlaylists();

  if (status === RequestStatus.ERROR) {
    return (
      <Notice
        action={
          <Button variant="secondary" size="sm" onClick={reload}>
            Try again
          </Button>
        }
      >
        Your playlists could not be loaded.
      </Notice>
    );
  }
  if (status !== RequestStatus.SUCCESS) return <MediaNavSkeleton label="Loading your playlists" />;
  if (playlists.length === 0) return <Notice>You have no playlists yet.</Notice>;

  return (
    <MediaNav label="Playlists">
      {playlists.map(({ id, name, imageUrl, trackCount }) => (
        <MediaLink
          key={id}
          title={name}
          subtitle={`Playlist · ${formatTrackCount(trackCount)}`}
          imageUrl={imageUrl}
        >
          {/* The search and the sorting do not change which playlist is the current one. */}
          <Link
            to="/playlists/$playlistId"
            params={{ playlistId: id }}
            activeOptions={{ exact: true, includeSearch: false }}
          />
        </MediaLink>
      ))}
    </MediaNav>
  );
};
