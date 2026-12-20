import type { ListPage } from "@/types/pagination";

import { request } from "./client";
import type { Page } from "./responses";

interface PageRequest {
  url: string;
  limit: number;
  cursor: number;
  signal?: AbortSignal;
}

/** The cursor is Spotify's offset: it also counts the items that the app leaves out. */
export async function fetchPage<T>({
  url,
  limit,
  cursor,
  signal
}: PageRequest): Promise<ListPage<T>> {
  const params = { limit, offset: cursor };
  const { items, next } = await request<Page<T>>({ url, params, signal });
  return { items, nextCursor: next ? cursor + limit : undefined };
}
