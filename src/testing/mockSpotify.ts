import { http, HttpResponse } from "msw";

import { server } from "./server";

export interface MockRequest {
  method: string;
  /** The full URL, with its query string. */
  url: string;
  /** The access token the request was sent with. */
  token?: string;
  /** The serialized body. */
  body?: string;
}

type Reply = { status?: number; data?: unknown };

/**
 * Answers every request to Spotify until the end of the test, in place of the default handlers.
 * Returns the requests it receives.
 */
export function mockSpotify(reply: (request: MockRequest) => Reply | Promise<Reply>) {
  const requests: MockRequest[] = [];

  server.use(
    http.all(/^https:\/\/(api|accounts)\.spotify\.com\//, async ({ request }) => {
      const mockRequest: MockRequest = {
        method: request.method,
        url: request.url,
        token: request.headers.get("Authorization")?.replace("Bearer ", ""),
        body: (await request.text()) || undefined
      };
      requests.push(mockRequest);

      const { status = 200, data } = await reply(mockRequest);
      return data === undefined
        ? new HttpResponse(null, { status })
        : HttpResponse.json(data, { status });
    })
  );

  return requests;
}
