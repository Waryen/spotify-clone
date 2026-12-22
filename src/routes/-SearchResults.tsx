import { useMemo } from "react";

import { useUser } from "@/containers/auth";
import { usePlaylist, usePlaylistTracks } from "@/containers/playlists";
import { useSearch } from "@/containers/search";
import type { Track } from "@/types/models";
import {
  AddButton,
  Highlight,
  InfiniteList,
  Notice,
  PageTitle,
  RetryButton,
  Stack,
  TrackTable,
  TrackTableSkeleton
} from "@/ui";

/** Says where the results are added, or why they cannot be. */
const describeAdditions = (
  { playlist, canEditTracks, ...library }: ReturnType<typeof usePlaylist>,
  { status, isDenied, retry }: ReturnType<typeof usePlaylistTracks>
) => {
  if (!playlist) {
    if (library.status === "error") {
      return {
        description: "Your playlists could not be loaded.",
        action: <RetryButton onClick={library.retry} />
      };
    }
    // The library shows that it is loading.
    if (library.status !== "success") return {};
    return { description: "This playlist is not in your library, so nothing can be added to it." };
  }
  const { name } = playlist;
  if (!canEditTracks) {
    return {
      description: `Tracks cannot be added to ${name}: only its owner can, as it is not collaborative.`
    };
  }
  if (isDenied) {
    return {
      description: `Spotify does not give access to the tracks of ${name} here, so nothing can be added to it.`
    };
  }
  if (status === "error") {
    return {
      description: `The tracks of ${name} could not be loaded.`,
      action: <RetryButton onClick={retry} />
    };
  }
  return {
    description: (
      <>
        Adding to <Highlight>{name}</Highlight>
      </>
    ),
    status: status !== "success" && `Loading the tracks of ${name} before results can be added…`
  };
};

/**
 * Takes the place of the content of a page while its URL has a search. The results can be added to
 * the selected playlist, if the user can edit it.
 */
export const SearchResults = ({ query, playlistId }: { query: string; playlistId?: string }) => {
  const title = `Results for “${query}”`;
  // Also lets the library show which playlist is selected, once it has loaded it.
  const library = usePlaylist(playlistId, useUser()?.id);
  const { canEditTracks } = library;
  // They all load, to know which results the playlist already holds.
  const open = usePlaylistTracks(canEditTracks ? playlistId : undefined);
  const { isDenied, addedUris, add } = open;
  const isComplete = open.status === "success";
  const { tracks, status, hasMore, loadMore } = useSearch(query);

  const action = useMemo(
    () =>
      canEditTracks && !isDenied
        ? {
            label: "Add",
            render: (track: Track) => (
              <AddButton
                itemName={track.name}
                isAdded={addedUris.has(track.uri)}
                disabled={!isComplete}
                onAdd={() => add(track)}
              />
            )
          }
        : undefined,
    [canEditTracks, isDenied, isComplete, addedUris, add]
  );
  const additions = playlistId
    ? describeAdditions(library, open)
    : { description: "Select a playlist in your library to add tracks to it." };

  return (
    <Stack>
      <PageTitle title={title} {...additions} />
      <InfiniteList
        owner="the"
        items="results"
        isEmpty={tracks.length === 0}
        // The focus stays in the search field, so screen readers have to be told.
        empty={<Notice role="alert">{`No tracks match “${query}”.`}</Notice>}
        status={status}
        hasMore={hasMore}
        skeleton={<TrackTableSkeleton />}
        onLoadMore={loadMore}
      >
        <TrackTable label={title} tracks={tracks} action={action} />
      </InfiniteList>
    </Stack>
  );
};
