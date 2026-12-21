import { Link, useParams, useSearch } from "@tanstack/react-router";

import { usePlaylists } from "@/containers/playlists";
import { RequestStatus } from "@/types/requests";
import { Button, InfiniteScroll, MediaLink, MediaNav, MediaNavSkeleton, Notice } from "@/ui";

import { withTrackCount } from "./-withTrackCount";

/** The playlists of the user, in the sidebar of every page. */
export const Library = () => {
  const { playlists, playlistsInCreation, status, hasMore, loadMore } = usePlaylists();
  const isEmpty = playlists.length === 0 && playlistsInCreation.length === 0;
  const { playlistId } = useParams({ strict: false });
  const { q } = useSearch({ strict: false });
  // A search without a playlist asks for one to add its results to, so it stays. Otherwise selecting
  // a playlist leaves the search to show its tracks.
  const search = playlistId === undefined && q ? { q } : undefined;

  if (isEmpty && status === RequestStatus.ERROR) {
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
  if (isEmpty && status !== RequestStatus.SUCCESS) {
    return <MediaNavSkeleton label="Loading your playlists" />;
  }
  if (isEmpty) return <Notice>You have no playlists yet.</Notice>;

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
        {/* Spotify has not given them an ID yet, so there is nothing to open. */}
        {playlistsInCreation.map(({ key, name }) => (
          <MediaLink key={key} title={name} subtitle="Creating…" />
        ))}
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
              search={search}
              activeOptions={{ exact: true, includeSearch: false }}
            />
          </MediaLink>
        ))}
      </MediaNav>
    </InfiniteScroll>
  );
};
