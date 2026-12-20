import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";

import { usePlaylist, usePlaylistTracks } from "@/containers/playlists";
import type { Playlist } from "@/types/models";
import { RequestStatus } from "@/types/requests";
import {
  Button,
  InfiniteScroll,
  MediaHeader,
  MediaHeaderSkeleton,
  Message,
  Notice,
  Stack,
  TrackTable,
  TrackTableSkeleton
} from "@/ui";

import { SearchResults } from "./-SearchResults";
import { withTrackCount } from "./-withTrackCount";

const DEFAULT_ORDER = "asc";

/** Without `sort`, the tracks keep the order of the playlist. */
const searchSchema = z.object({
  sort: z.enum(["title", "artist", "album", "duration"]).optional().catch(undefined),
  order: z.enum(["asc", "desc"]).default(DEFAULT_ORDER).catch(DEFAULT_ORDER)
});

const PlaylistTracks = ({ playlist }: { playlist: Playlist }) => {
  const { tracks, status, hasMore, isDenied, loadMore } = usePlaylistTracks(playlist.id);

  if (isDenied) {
    return (
      <Notice
        // No toast tells screen readers about it.
        role="alert"
        action={
          playlist.url && (
            <Button asChild variant="secondary" size="sm">
              <a href={playlist.url}>Open in Spotify</a>
            </Button>
          )
        }
      >
        Spotify does not give access to the tracks of this playlist here.
      </Notice>
    );
  }
  if (tracks.length === 0 && status === RequestStatus.ERROR) {
    return (
      <Notice
        action={
          <Button variant="secondary" size="sm" onClick={loadMore}>
            Try again
          </Button>
        }
      >
        The tracks could not be loaded.
      </Notice>
    );
  }
  if (tracks.length === 0 && status !== RequestStatus.SUCCESS) {
    return <TrackTableSkeleton label="Loading the tracks" />;
  }
  if (tracks.length === 0) {
    return (
      <Notice>There are no tracks in this playlist yet. Search for tracks to add some.</Notice>
    );
  }
  return (
    <InfiniteScroll
      hasMore={hasMore}
      isLoading={status === RequestStatus.PENDING}
      hasFailed={status === RequestStatus.ERROR}
      loadingLabel="Loading more tracks"
      errorMessage="More tracks could not be loaded."
      skeleton={<TrackTableSkeleton />}
      onLoadMore={loadMore}
    >
      <TrackTable label={`Tracks of ${playlist.name}`} tracks={tracks} />
    </InfiniteScroll>
  );
};

const PlaylistPage = () => {
  const { playlistId } = Route.useParams();
  const { q } = Route.useSearch();
  // Also needed during a search: the library shows which playlist is selected once it has loaded it.
  const { playlist, status, retry } = usePlaylist(playlistId);

  if (q) return <SearchResults query={q} />;

  if (playlist) {
    const { name, description, ownerName, trackCount, imageUrl } = playlist;
    return (
      <Stack>
        <MediaHeader
          kind="Playlist"
          title={name}
          description={description}
          details={withTrackCount(ownerName, trackCount)}
          imageUrl={imageUrl}
        />
        <PlaylistTracks playlist={playlist} />
      </Stack>
    );
  }
  if (status === RequestStatus.ERROR) {
    return (
      <Message
        title="Something went wrong"
        description="This playlist could not be loaded."
        action={<Button onClick={retry}>Try again</Button>}
      />
    );
  }
  if (status !== RequestStatus.SUCCESS) {
    return (
      <Stack>
        <MediaHeaderSkeleton label="Loading the playlist" />
        <TrackTableSkeleton label="Loading the tracks" />
      </Stack>
    );
  }
  return (
    <Message
      title="Playlist not found"
      description="This playlist is not in your library."
      action={
        <Button asChild>
          <Link to="/">Go to the home page</Link>
        </Button>
      }
    />
  );
};

export const Route = createFileRoute("/playlists/$playlistId")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ order: DEFAULT_ORDER })] },
  component: PlaylistPage
});
