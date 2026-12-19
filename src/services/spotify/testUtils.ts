import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

import { client } from "./client";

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

/** Answers every request to Spotify in unit tests, in place of the network. */
export function mockSpotify(reply: (request: MockRequest) => Reply | Promise<Reply>) {
  const requests: MockRequest[] = [];

  const adapter = async (config: InternalAxiosRequestConfig) => {
    const authorization = config.headers.get("Authorization");
    const request: MockRequest = {
      method: (config.method ?? "get").toUpperCase(),
      url: axios.getUri(config),
      token: authorization ? String(authorization).replace("Bearer ", "") : undefined,
      body: config.data
    };
    requests.push(request);

    const { status = 200, data } = await reply(request);
    const response = { status, data, statusText: "", headers: {}, config };
    if (status >= 400) {
      throw new AxiosError(`Request failed: ${status}`, undefined, config, undefined, response);
    }
    return response;
  };

  // Token requests do not go through the API client.
  client.defaults.adapter = adapter;
  axios.defaults.adapter = adapter;

  return requests;
}
