import { isAxiosError } from "axios";

/** A request to Spotify that failed, with a message that can be shown to the user. */
export class SpotifyError extends Error {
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

/** The API describes its errors with an object, the accounts service with a code. */
type ErrorResponse = { error?: { message?: string } | string; error_description?: string };

export const toSpotifyError = (error: unknown) => {
  if (!isAxiosError<ErrorResponse | undefined>(error)) {
    return new SpotifyError(error instanceof Error ? error.message : String(error));
  }
  const { data, status } = error.response ?? {};
  return typeof data?.error === "string"
    ? new SpotifyError(data.error_description || data.error, status, data.error)
    : new SpotifyError(data?.error?.message || error.message, status);
};
