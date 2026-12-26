import type {
  CurrentUserResponse,
  PlaylistItemResponse,
  PlaylistResponse,
  TrackResponse
} from "@/services/spotify/responses";

/**
 * What Spotify answers in the end-to-end tests. Each factory returns a valid response, and a test
 * overrides only the fields it is about.
 */

// Inlined, so that showing a cover does not need the network.
const images = [{ url: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E" }];

export const USER = { id: "user-1", display_name: "Ada" };
export const STRANGER = { id: "user-2", display_name: "Grace" };

/** Without its track count, which depends on what it holds. */
export const createPlaylist = (
  id: string,
  name: string,
  overrides: Partial<PlaylistResponse> = {}
): PlaylistResponse => ({
  id,
  name,
  description: `Description of ${name}`,
  collaborative: false,
  external_urls: { spotify: `https://open.spotify.com/playlist/${id}` },
  images,
  owner: USER,
  ...overrides
});

export const createTrack = (
  name: string,
  overrides: Partial<TrackResponse> = {}
): TrackResponse => ({
  type: "track",
  uri: `spotify:track:${name}`,
  name,
  duration_ms: 180_000,
  artists: [{ name: "Ada" }, { name: "Grace" }],
  album: { name: "Album", images },
  ...overrides
});

/** From "Track `count`" to "Track 1". */
export const createTracks = (count: number) =>
  Array.from({ length: count }, (_, i) => createTrack(`Track ${count - i}`));

/** The body of an error of the API. The accounts service has its own format. */
export const createError = (status: number, message: string) => ({ error: { status, message } });

const TRACKS = [
  createTrack("First track"),
  createTrack("Second track", { artists: [{ name: "Grace" }] }),
  createTrack("Third track", { album: { name: "Another album", images: [] } })
];

/** What Spotify holds. A test sets the parts it is about, and the calls of the app change it. */
export const createSpotify = () => ({
  /** The only access token it accepts. By default, it accepts them all. */
  accessToken: undefined as string | undefined,
  /** The user who is logged in, with their picture. */
  user: { ...USER, images } as CurrentUserResponse,
  /** The library of the user. The track counts follow from `items`, unless they are given. */
  playlists: [createPlaylist("p1", "Mix"), createPlaylist("p2", "Focus")],
  /** What each playlist holds. */
  items: { p1: [...TRACKS], p2: [...TRACKS] } as Record<string, PlaylistItemResponse["item"][]>,
  /** What every search finds. */
  results: [...TRACKS]
});

export type Spotify = ReturnType<typeof createSpotify>;
