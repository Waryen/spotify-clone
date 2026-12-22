import { http, HttpResponse } from "msw";

import type { PlaylistDetails as NewPlaylist } from "@/types/models";

import {
  createPage,
  createPlaylistItem,
  createPlaylistResponse,
  PLAYLISTS,
  TRACKS,
  USER
} from "./fixtures";

const API = "https://api.spotify.com/v1";

/**
 * The default answers of the Spotify API, for the end-to-end tests (`e2e/fixtures.ts`). They keep
 * no state: a change succeeds but does not affect later reads. The accounts service has none, so a
 * test that logs in or refreshes a token says so.
 */
export const handlers = [
  http.get(`${API}/me`, () => HttpResponse.json(USER)),
  http.get(`${API}/me/playlists`, () => HttpResponse.json(createPage(PLAYLISTS))),
  http.post<never, NewPlaylist>(`${API}/me/playlists`, async ({ request }) => {
    const { name, description } = await request.json();
    const playlist = createPlaylistResponse({ id: "new-playlist", name, description });
    return HttpResponse.json(playlist, { status: 201 });
  }),
  http.get<{ playlistId: string }>(`${API}/playlists/:playlistId`, ({ params }) =>
    HttpResponse.json(createPlaylistResponse({ id: params.playlistId }))
  ),
  http.put(`${API}/playlists/:playlistId`, () => new HttpResponse(null, { status: 200 })),
  http.get(`${API}/playlists/:playlistId/items`, () =>
    HttpResponse.json(createPage(TRACKS.map(createPlaylistItem)))
  ),
  http.post(`${API}/playlists/:playlistId/items`, () =>
    HttpResponse.json({ snapshot_id: "snapshot-2" }, { status: 201 })
  ),
  http.put(`${API}/playlists/:playlistId/items`, () =>
    HttpResponse.json({ snapshot_id: "snapshot-2" })
  ),
  http.delete(`${API}/playlists/:playlistId/items`, () =>
    HttpResponse.json({ snapshot_id: "snapshot-2" })
  ),
  http.get(`${API}/search`, () => HttpResponse.json({ tracks: createPage(TRACKS) }))
];
