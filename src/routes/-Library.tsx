import { Link, useParams, useSearch } from "@tanstack/react-router";

import { usePlaylists } from "@/containers/playlists";
import { InfiniteList, MediaLink, MediaNav, MediaNavSkeleton, Notice } from "@/ui";

import { withTrackCount } from "./-withTrackCount";

/** The playlists of the user, in the sidebar of every page. */
export const Library = () => {
  const { playlists, creations, status, hasMore, loadMore } = usePlaylists();
  const { playlistId } = useParams({ strict: false });
  const { q } = useSearch({ strict: false });
  // A search without a playlist asks for one to add its results to, so it stays. Otherwise selecting
  // a playlist leaves the search to show its tracks.
  const search = playlistId === undefined && q ? { q } : undefined;

  return (
    <InfiniteList
      owner="your"
      items="playlists"
      isEmpty={playlists.length === 0 && creations.length === 0}
      empty={<Notice>You have no playlists yet.</Notice>}
      status={status}
      hasMore={hasMore}
      skeleton={<MediaNavSkeleton />}
      onLoadMore={loadMore}
    >
      <MediaNav label="Playlists">
        {creations.map(({ key, name }) => (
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
    </InfiniteList>
  );
};
