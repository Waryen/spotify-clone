import { createFileRoute, Link, stripSearchParams, useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import { z } from "zod";

import { useUser } from "@/containers/auth";
import {
  nextTrackSorting,
  SORT_ORDERS,
  sortTracks,
  TRACK_SORTS,
  type TrackSort,
  useDetailsEditing,
  usePlaylist,
  usePlaylistTracks,
  useTrackMoves,
  useTrackRemovals
} from "@/containers/playlists";
import type { Playlist, Track } from "@/types/models";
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

import { EditPlaylistDetails } from "./-EditPlaylistDetails";
import { withTrackCount } from "./-withTrackCount";

const DEFAULT_ORDER = "asc";

/** Without `sort`, the tracks keep the order of the playlist. */
const searchSchema = z.object({
  sort: z.enum(TRACK_SORTS).optional().catch(undefined),
  order: z.enum(SORT_ORDERS).default(DEFAULT_ORDER).catch(DEFAULT_ORDER)
});

const PlaylistTracks = ({ playlist }: { playlist: Playlist }) => {
  const { tracks, status, hasMore, isComplete, isDenied, loadMore } = usePlaylistTracks(
    playlist.id
  );
  const user = useUser();
  const { canRemove, remove } = useTrackRemovals(playlist, user?.id);
  const { canMove, isBusy, move } = useTrackMoves(playlist, user?.id);
  const { sort, order } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  // Only once every track is in: sorting those loaded so far would move the rows at each page.
  const shownSort = isComplete ? sort : undefined;
  const sortedTracks = useMemo(
    () => sortTracks(tracks, { sort: shownSort, order }),
    [tracks, shownSort, order]
  );
  const onSort = useCallback(
    (column: TrackSort) =>
      void navigate({
        // From the URL as it is now: two clicks can come before the page renders again.
        search: (previous) => {
          const next = nextTrackSorting(previous, column);
          return { ...previous, sort: next.sort, order: next.order };
        },
        // Each sort is not a page to go back to.
        replace: true
      }),
    [navigate]
  );

  // No confirmation: the track goes back if Spotify rejects the removal.
  const action = useMemo(
    () =>
      canRemove
        ? {
            label: "Remove",
            render: (track: Track) => (
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Remove ${track.name}`}
                onClick={() => remove(track)}
              >
                Remove
              </Button>
            )
          }
        : undefined,
    [canRemove, remove]
  );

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
  // With more pages, the tracks of the next one are on their way.
  if (tracks.length === 0 && (status !== RequestStatus.SUCCESS || hasMore)) {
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
      <TrackTable
        label={`Tracks of ${playlist.name}`}
        tracks={sortedTracks}
        action={action}
        sorting={{
          column: shownSort,
          order,
          disabled: !isComplete,
          disabledReason: "The tracks can be sorted once they have all loaded.",
          onSort
        }}
        // Only in the playlist's own order, among the tracks loaded so far.
        reordering={canMove && !sort ? { onMove: move, disabled: isBusy } : undefined}
      />
    </InfiniteScroll>
  );
};

const PlaylistHeader = ({ playlist }: { playlist: Playlist }) => {
  const user = useUser();
  const { canEdit, edit } = useDetailsEditing(playlist, user?.id);
  const { name, description, ownerName, trackCount, imageUrl } = playlist;

  return (
    <MediaHeader
      kind="Playlist"
      title={name}
      description={description}
      details={withTrackCount(ownerName, trackCount)}
      imageUrl={imageUrl}
      actions={canEdit && <EditPlaylistDetails details={{ name, description }} onEdit={edit} />}
    />
  );
};

const PlaylistPage = () => {
  const { playlistId } = Route.useParams();
  const { playlist, status, retry } = usePlaylist(playlistId);

  if (playlist) {
    return (
      <Stack>
        <PlaylistHeader playlist={playlist} />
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
