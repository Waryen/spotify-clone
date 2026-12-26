import { createFileRoute, Link, stripSearchParams, useNavigate } from "@tanstack/react-router";
import { CircleMinus, Pencil } from "lucide-react";
import { useMemo } from "react";
import { z } from "zod";

import { useUser } from "@/containers/auth";
import {
  nextTrackSorting,
  sortTracks,
  TRACK_SORTS,
  type TrackSort,
  usePlaylist,
  usePlaylistTracks
} from "@/containers/playlists";
import type { Playlist, Track } from "@/types/models";
import {
  Button,
  InfiniteList,
  Loading,
  MediaHeader,
  MediaHeaderSkeleton,
  Message,
  Notice,
  Stack,
  TrackTable,
  TrackTableSkeleton
} from "@/ui";

import { PlaylistDetailsDialog } from "./-PlaylistDetailsDialog";
import { withTrackCount } from "./-withTrackCount";

const DEFAULT_ORDER = "asc";

/** Without `sort`, the tracks keep the order of the playlist. */
const searchSchema = z.object({
  sort: z.enum(TRACK_SORTS).optional().catch(undefined),
  order: z.enum(["asc", "desc"]).default(DEFAULT_ORDER).catch(DEFAULT_ORDER)
});

type PlaylistTracksProps = { playlist: Playlist; canEdit: boolean };

const PlaylistTracks = ({ playlist, canEdit }: PlaylistTracksProps) => {
  const open = usePlaylistTracks(playlist.id);
  const { tracks, status, isDenied, isChanging, remove, move, retry } = open;
  const { sort, order } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const isComplete = status === "success";
  // Only once every track is in: sorting those loaded so far would move the rows at each page.
  const appliedSort = isComplete ? sort : undefined;
  const sortedTracks = useMemo(
    () => sortTracks(tracks, { sort: appliedSort, order }),
    [tracks, appliedSort, order]
  );
  const onSort = (column: TrackSort) =>
    void navigate({
      // From the URL as it is now: two clicks can come before the page renders again.
      search: (previous) => ({
        ...previous,
        sort: undefined,
        ...nextTrackSorting(previous, column)
      }),
      // Each sort is not a page to go back to.
      replace: true
    });

  // No confirmation: the track goes back if Spotify rejects the removal.
  const action = useMemo(
    () =>
      canEdit
        ? {
            label: "Remove",
            render: (track: Track) => (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${track.name}`}
                onClick={() => remove(track)}
              >
                <CircleMinus aria-hidden="true" />
              </Button>
            )
          }
        : undefined,
    [canEdit, remove]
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
  return (
    <InfiniteList
      owner="the"
      items="tracks"
      isEmpty={tracks.length === 0}
      empty={
        <Notice>There are no tracks in this playlist yet. Search for tracks to add some.</Notice>
      }
      status={status}
      hasMore={!isComplete}
      skeleton={<TrackTableSkeleton />}
      onLoadMore={retry}
    >
      <TrackTable
        label={`Tracks of ${playlist.name}`}
        tracks={sortedTracks}
        action={action}
        sorting={{ column: sort, order, pending: !isComplete, onSort }}
        // Only in the playlist's own order, among the tracks loaded so far.
        onMove={canEdit && !sort ? move : undefined}
        isMoveDisabled={isChanging}
      />
    </InfiniteList>
  );
};

const PlaylistPage = () => {
  const { playlistId } = Route.useParams();
  const library = usePlaylist(playlistId, useUser()?.id);
  const { playlist, status, retry, canEditTracks, canEditDetails, editDetails } = library;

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
          actions={
            canEditDetails && (
              <PlaylistDetailsDialog
                title="Edit details"
                icon={Pencil}
                label="Edit details"
                submitLabel="Save"
                initial={{ name, description }}
                onSubmit={editDetails}
              />
            )
          }
        />
        <PlaylistTracks playlist={playlist} canEdit={canEditTracks} />
      </Stack>
    );
  }
  if (status === "error") {
    return (
      <Message
        title="Something went wrong"
        description="This playlist could not be loaded."
        action={<Button onClick={retry}>Try again</Button>}
      />
    );
  }
  if (status !== "success") {
    return (
      <Stack>
        <Loading label="Loading the playlist">
          <MediaHeaderSkeleton />
        </Loading>
        <Loading label="Loading the tracks">
          <TrackTableSkeleton />
        </Loading>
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
