import { request } from "./client";
import type { Page } from "./responses";

/** Fetches a whole list, one page after the other to stay clear of Spotify's rate limit. */
export async function fetchAllPages<T>(
  url: string,
  limit: number,
  signal?: AbortSignal
): Promise<T[]> {
  const items: T[] = [];
  for (let offset = 0; ; offset += limit) {
    const page = await request<Page<T>>({ url, params: { limit, offset }, signal });
    items.push(...page.items);
    if (!page.next) return items;
  }
}
