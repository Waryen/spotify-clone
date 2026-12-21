import { useMemo } from "react";

import { useUser } from "@/containers/auth";
import { PlaylistAccess, usePlaylist, useTrackAdditions } from "@/containers/playlists";
import { useSearch } from "@/containers/search";
import type { Playlist, Track } from "@/types/models";
import { RequestStatus } from "@/types/requests";
import {
  AddButton,
  Button,
  Highlight,
  InfiniteScroll,
  Notice,
  PageTitle,
  Stack,
  TrackTable,
  TrackTableSkeleton
} from "@/ui";

type Additions = ReturnType<typeof useTrackAdditions>;

const Results = ({
  query,
  title,
  additions
}: {
  query: string;
  title: string;
  additions: Additions;
}) => {
  const { tracks, status, hasMore, loadMore } = useSearch(query);
  const { access, status: additionStatus, isDenied, addedUris, add } = additions;

  const action = useMemo(
    () =>
      access === PlaylistAccess.EDITABLE && !isDenied
        ? {
            label: "Add",
            render: (track: Track) => (
              <AddButton
                itemName={track.name}
                isAdded={addedUris.has(track.uri)}
                // What the playlist holds is not known yet.
                disabled={additionStatus !== RequestStatus.SUCCESS}
                onAdd={() => add(track)}
              />
            )
          }
        : undefined,
    [access, isDenied, additionStatus, addedUris, add]
  );

  if (tracks.length === 0 && status === RequestStatus.ERROR) {
    return (
      <Notice
        action={
          <Button variant="secondary" size="sm" onClick={loadMore}>
            Try again
          </Button>
        }
      >
        The results could not be loaded.
      </Notice>
    );
  }
  if (tracks.length === 0 && status !== RequestStatus.SUCCESS) {
    return <TrackTableSkeleton label="Loading the results" />;
  }
  if (tracks.length === 0) {
    // The focus stays in the search field, so screen readers have to be told.
    return <Notice role="alert">{`No tracks match “${query}”.`}</Notice>;
  }
  return (
    <InfiniteScroll
      hasMore={hasMore}
      isLoading={status === RequestStatus.PENDING}
      hasFailed={status === RequestStatus.ERROR}
      loadingLabel="Loading more results"
      errorMessage="More results could not be loaded."
      skeleton={<TrackTableSkeleton />}
      onLoadMore={loadMore}
    >
      <TrackTable label={title} tracks={tracks} action={action} />
    </InfiniteScroll>
  );
};

/** Says where the results are added, or why they cannot be. */
const AdditionsTitle = ({
  title,
  playlist,
  library,
  additions: { access, status, isDenied, retry }
}: {
  title: string;
  playlist?: Playlist;
  /** The search in the library for the selected playlist, until it is found. */
  library?: ReturnType<typeof usePlaylist>;
  additions: Additions;
}) => {
  if (library?.status === RequestStatus.ERROR) {
    return (
      <PageTitle
        title={title}
        description="Your playlists could not be loaded."
        action={
          <Button variant="secondary" size="sm" onClick={library.retry}>
            Try again
          </Button>
        }
      />
    );
  }
  // The library shows that it is loading.
  if (library && library.status !== RequestStatus.SUCCESS) return <PageTitle title={title} />;
  if (library) {
    return (
      <PageTitle
        title={title}
        description="This playlist is not in your library, so nothing can be added to it."
      />
    );
  }
  if (!playlist || access === PlaylistAccess.NONE) {
    return (
      <PageTitle
        title={title}
        description="Select a playlist in your library to add tracks to it."
      />
    );
  }
  if (access === PlaylistAccess.READ_ONLY) {
    return (
      <PageTitle
        title={title}
        description={`Tracks cannot be added to ${playlist.name}: only its owner can, as it is not collaborative.`}
      />
    );
  }
  if (isDenied) {
    return (
      <PageTitle
        title={title}
        description={`Spotify does not give access to the tracks of ${playlist.name} here, so nothing can be added to it.`}
      />
    );
  }
  if (status === RequestStatus.ERROR) {
    return (
      <PageTitle
        title={title}
        description={`The tracks of ${playlist.name} could not be loaded.`}
        action={
          <Button variant="secondary" size="sm" onClick={retry}>
            Try again
          </Button>
        }
      />
    );
  }
  return (
    <PageTitle
      title={title}
      description={
        <>
          Adding to <Highlight>{playlist.name}</Highlight>
        </>
      }
      status={
        status === RequestStatus.PENDING
          ? `Loading the tracks of ${playlist.name} before results can be added…`
          : undefined
      }
    />
  );
};

/**
 * Takes the place of the content of a page while its URL has a search. The results can be added to
 * the selected playlist, if the user can edit it.
 */
export const SearchResults = ({ query, playlistId }: { query: string; playlistId?: string }) => {
  const title = `Results for “${query}”`;
  const user = useUser();
  // Also lets the library show which playlist is selected, once it has loaded it.
  const library = usePlaylist(playlistId);
  const { playlist } = library;
  const additions = useTrackAdditions(playlist, user?.id);

  return (
    <Stack>
      <AdditionsTitle
        title={title}
        playlist={playlist}
        library={playlistId === undefined || playlist ? undefined : library}
        additions={additions}
      />
      <Results query={query} title={title} additions={additions} />
    </Stack>
  );
};
