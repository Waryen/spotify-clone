import { isAxiosError } from "axios";

/** A request to Spotify that failed, with a message that can be shown to the user. */
export class SpotifyError extends Error {
  name = "SpotifyError";

  constructor(
    message: string,
    /** The HTTP status, if Spotify answered. */
    readonly status?: number,
    /** The error code of the accounts service, e.g. `invalid_grant`. */
    readonly code?: string
  ) {
    super(message);
  }
}

/** The token was rejected and could not be renewed: the user has to log in again. */
export class SessionExpiredError extends SpotifyError {
  name = "SessionExpiredError";

  constructor() {
    super("Your session has expired", 401);
  }
}

// The API and the accounts service describe their errors differently.
type ErrorResponse =
  { error?: { message?: string } } | { error?: string; error_description?: string };

export function toSpotifyError(error: unknown): SpotifyError {
  if (!isAxiosError<ErrorResponse | undefined>(error)) {
    return new SpotifyError(error instanceof Error ? error.message : String(error));
  }
  const data = error.response?.data;
  const status = error.response?.status;
  if (typeof data?.error === "string") {
    const description = "error_description" in data ? data.error_description : undefined;
    return new SpotifyError(description || data.error, status, data.error);
  }
  return new SpotifyError(data?.error?.message || error.message, status);
}
