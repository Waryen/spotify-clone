import { http, HttpResponse } from "msw";

import type { Page, PlaylistResponse } from "@/services/spotify/responses";

import { createError, createPlaylist, type Spotify } from "./fixtures";

const API = "https://api.spotify.com/v1";

/** The page of a list that a request asks for. */
const getPage = <T>({ url }: Request, all: T[]): Page<T> => {
  const { searchParams } = new URL(url);
  const offset = Number(searchParams.get("offset"));
  const end = offset + Number(searchParams.get("limit"));
  return { items: all.slice(offset, end), next: end < all.length ? "next" : null };
};

/**
 * The answers of the Spotify API, for the end-to-end tests (`e2e/fixtures.ts`): they read and change
 * what `spotify` holds. The accounts service has none, so a test that logs in or refreshes a token
 * says so.
 */
export const createHandlers = (spotify: Spotify) => {
  let version = 1;
  let created = 0;
  const items = `${API}/playlists/:id/items`;
  const withTrackCount = (playlist: PlaylistResponse) => ({
    items: { total: spotify.items[playlist.id]?.length ?? 0 },
    ...playlist
  });
  const changeItems = (id: string, change: (items: Spotify["items"][string]) => void) => {
    change(spotify.items[id]);
    return HttpResponse.json({ snapshot_id: `s${++version}` });
  };

  return [
    http.all(`${API}/*`, ({ request }) => {
      const { accessToken } = spotify;
      if (!accessToken || request.headers.get("authorization") === `Bearer ${accessToken}`) return;
      return HttpResponse.json(createError(401, "The access token expired"), { status: 401 });
    }),
    http.get(`${API}/me`, () => HttpResponse.json(spotify.user)),
    http.get(`${API}/me/playlists`, ({ request }) =>
      HttpResponse.json(getPage(request, spotify.playlists.map(withTrackCount)))
    ),
    http.post<never, { name: string; description?: string }>(
      `${API}/me/playlists`,
      async ({ request }) => {
        const { name, description = null } = await request.json();
        const id = `new-${++created}`;
        const playlist = createPlaylist(id, name, { description, images: null });
        spotify.playlists.unshift(playlist);
        spotify.items[id] = [];
        return HttpResponse.json(withTrackCount(playlist), { status: 201 });
      }
    ),
    http.get<{ id: string }>(`${API}/playlists/:id`, () =>
      HttpResponse.json({ snapshot_id: `s${version}` })
    ),
    http.put<{ id: string }, Partial<PlaylistResponse>>(
      `${API}/playlists/:id`,
      async ({ params, request }) => {
        const playlist = spotify.playlists.find(({ id }) => id === params.id)!;
        Object.assign(playlist, await request.json());
        return new HttpResponse();
      }
    ),
    http.get<{ id: string }>(items, ({ params, request }) =>
      HttpResponse.json(
        getPage(
          request,
          spotify.items[params.id].map((item) => ({ item }))
        )
      )
    ),
    http.post<{ id: string }, { uris: string[] }>(items, async ({ params, request }) => {
      const { uris } = await request.json();
      return changeItems(params.id, (items) =>
        items.push(...spotify.results.filter(({ uri }) => uris.includes(uri)))
      );
    }),
    http.put<{ id: string }, { range_start: number; insert_before: number }>(
      items,
      async ({ params, request }) => {
        const { range_start: from, insert_before: to } = await request.json();
        return changeItems(params.id, (items) => {
          const moved = items.splice(from, 1);
          items.splice(to > from ? to - 1 : to, 0, ...moved);
        });
      }
    ),
    http.delete<{ id: string }, { items: { uri: string }[] }>(
      items,
      async ({ params, request }) => {
        const uris = (await request.json()).items.map(({ uri }) => uri);
        return changeItems(params.id, (items) => {
          const kept = items.filter((item) => item?.type !== "track" || !uris.includes(item.uri));
          items.splice(0, items.length, ...kept);
        });
      }
    ),
    http.get(`${API}/search`, ({ request }) =>
      HttpResponse.json({ tracks: getPage(request, spotify.results) })
    )
  ];
};
