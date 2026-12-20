import { Link } from "@tanstack/react-router";

import { usePlaylists } from "@/containers/playlists";
import { RequestStatus } from "@/types/requests";
import { Button, InfiniteScroll, MediaLink, MediaNav, MediaNavSkeleton, Notice } from "@/ui";

import { withTrackCount } from "./-withTrackCount";

/** The playlists of the user, in the sidebar of every page. */
export const Library = () => {
  const { playlists, status, hasMore, loadMore } = usePlaylists();

  if (playlists.length === 0 && status === RequestStatus.ERROR) {
    return (
      <Notice
        action={
          <Button variant="secondary" size="sm" onClick={loadMore}>
            Try again
          </Button>
        }
      >
        Your playlists could not be loaded.
      </Notice>
    );
  }
  if (playlists.length === 0 && status !== RequestStatus.SUCCESS) {
    return <MediaNavSkeleton label="Loading your playlists" />;
  }
  if (playlists.length === 0) return <Notice>You have no playlists yet.</Notice>;

  return (
    <InfiniteScroll
      hasMore={hasMore}
      isLoading={status === RequestStatus.PENDING}
      hasFailed={status === RequestStatus.ERROR}
      loadingLabel="Loading more playlists"
      errorMessage="More playlists could not be loaded."
      skeleton={<MediaNavSkeleton />}
      onLoadMore={loadMore}
    >
      <MediaNav label="Playlists">
        {playlists.map(({ id, name, imageUrl, trackCount }) => (
          <MediaLink
            key={id}
            title={name}
            subtitle={withTrackCount("Playlist", trackCount)}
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
    </InfiniteScroll>
  );
};
