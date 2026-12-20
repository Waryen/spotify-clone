import { useSearch } from "@/containers/search";
import { RequestStatus } from "@/types/requests";
import { Button, InfiniteScroll, Notice, Stack, TrackTable, TrackTableSkeleton } from "@/ui";

const Results = ({ query, title }: { query: string; title: string }) => {
  const { tracks, status, hasMore, loadMore } = useSearch(query);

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
      <TrackTable label={title} tracks={tracks} />
    </InfiniteScroll>
  );
};

/** Takes the place of the content of a page while its URL has a search. */
export const SearchResults = ({ query }: { query: string }) => {
  const title = `Results for “${query}”`;

  return (
    <Stack>
      <h1>{title}</h1>
      <Results query={query} title={title} />
    </Stack>
  );
};
