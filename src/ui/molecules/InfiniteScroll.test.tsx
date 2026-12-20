import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { scrollToEnd } from "@/testing/intersectionObserver";

import { InfiniteScroll, type InfiniteScrollProps } from "..";

const setup = (props: Partial<InfiniteScrollProps> = {}) => {
  const onLoadMore = vi.fn();
  const ui = (overrides: Partial<InfiniteScrollProps>) => (
    <InfiniteScroll
      hasMore
      isLoading={false}
      hasFailed={false}
      loadingLabel="Loading more songs"
      errorMessage="More songs could not be loaded."
      skeleton={<p>Skeleton</p>}
      onLoadMore={onLoadMore}
      {...props}
      {...overrides}
    >
      <a href="/first">First</a>
      <a href="/last">Last</a>
    </InfiniteScroll>
  );
  const { container, rerender } = render(ui({}));
  return {
    container,
    onLoadMore,
    update: (overrides: Partial<InfiniteScrollProps>) => rerender(ui(overrides))
  };
};

describe("InfiniteScroll", () => {
  it("asks for more only near the end, and again if the end is still in view", () => {
    const { container, onLoadMore, update } = setup();
    expect(onLoadMore).not.toHaveBeenCalled();

    scrollToEnd(container);
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    update({ isLoading: true });
    scrollToEnd(container);
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    update({});
    scrollToEnd(container);
    expect(onLoadMore).toHaveBeenCalledTimes(2);
  });

  it("asks for nothing once there is no more", () => {
    const { container, onLoadMore } = setup({ hasMore: false });

    scrollToEnd(container);

    expect(onLoadMore).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("announces the loading in a region that is already there", () => {
    const { update } = setup();
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    expect(screen.queryByText("Skeleton")).not.toBeInTheDocument();

    update({ isLoading: true });

    expect(screen.getByRole("status")).toBe(status);
    expect(status).toHaveTextContent("Loading more songs");
    expect(screen.getByText("Skeleton")).toBeInTheDocument();
  });

  it("tries again only when asked to, and keeps the place of a keyboard user", async () => {
    const user = userEvent.setup();
    const { container, onLoadMore } = setup({ hasFailed: true });
    expect(screen.getByText("More songs could not be loaded.")).toBeInTheDocument();
    scrollToEnd(container);
    expect(onLoadMore).not.toHaveBeenCalled();

    screen.getByRole("button", { name: "Try again" }).focus();
    await user.keyboard("{Enter}");

    expect(onLoadMore).toHaveBeenCalledTimes(1);
    // The button goes away: the next Tab leads to the first of the new items.
    expect(screen.getByRole("link", { name: "Last" })).toHaveFocus();
  });
});
