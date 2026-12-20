import { http, HttpResponse } from "msw";

import { mockSpotify } from "@/testing/mockSpotify";
import { server } from "@/testing/server";

import { connectSession, request } from "./client";
import { SessionExpiredError, SpotifyError } from "./errors";

const unauthorized = {
  status: 401,
  data: { error: { status: 401, message: "The access token expired" } }
};

let token: string | undefined;
const renewAccessToken = vi.fn<() => Promise<string | undefined>>();
const end = vi.fn();

beforeEach(() => {
  token = "old";
  renewAccessToken.mockReset().mockImplementation(async () => (token = "new"));
  end.mockReset();
  connectSession({ getAccessToken: () => token, renewAccessToken, end });
});

describe("request", () => {
  it("calls the API with the access token and returns the data", async () => {
    const requests = mockSpotify(() => ({ data: { id: "1" } }));

    await expect(request({ url: "/me" })).resolves.toEqual({ id: "1" });

    expect(requests).toEqual([
      { method: "GET", url: "https://api.spotify.com/v1/me", token: "old", body: undefined }
    ]);
    expect(renewAccessToken).not.toHaveBeenCalled();
  });

  it("renews a rejected token once and retries the same request", async () => {
    const requests = mockSpotify(({ token }) => (token === "new" ? { data: "ok" } : unauthorized));

    await expect(
      request({ method: "POST", url: "/me/playlists", data: { name: "Mix" } })
    ).resolves.toBe("ok");

    expect(requests.map(({ token }) => token)).toEqual(["old", "new"]);
    expect(requests[1]).toEqual({ ...requests[0], token: "new" });
    expect(renewAccessToken).toHaveBeenCalledTimes(1);
    expect(end).not.toHaveBeenCalled();
  });

  it("shares one renewal between concurrent requests", async () => {
    mockSpotify(({ token }) => (token === "new" ? { data: "ok" } : unauthorized));

    await expect(
      Promise.all([request({ url: "/a" }), request({ url: "/b" }), request({ url: "/c" })])
    ).resolves.toEqual(["ok", "ok", "ok"]);

    expect(renewAccessToken).toHaveBeenCalledTimes(1);
  });

  it("does not renew again when a late rejection concerns a token already replaced", async () => {
    mockSpotify(({ token: sent }) => {
      if (sent === "new") return { data: "ok" };
      token = "new"; // Renewed while this request was in flight.
      return unauthorized;
    });

    await expect(request({ url: "/me" })).resolves.toBe("ok");

    expect(renewAccessToken).not.toHaveBeenCalled();
  });

  it("can renew again later", async () => {
    let valid = "new";
    mockSpotify(({ token }) => (token === valid ? { data: "ok" } : unauthorized));
    await request({ url: "/me" });

    valid = "newer";
    renewAccessToken.mockImplementation(async () => (token = "newer"));

    await expect(request({ url: "/me" })).resolves.toBe("ok");
    expect(renewAccessToken).toHaveBeenCalledTimes(2);
  });

  it("ends the session when the token cannot be renewed", async () => {
    const requests = mockSpotify(() => unauthorized);
    renewAccessToken.mockResolvedValue(undefined);

    await expect(request({ url: "/me" })).rejects.toBeInstanceOf(SessionExpiredError);

    expect(requests).toHaveLength(1);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("ends the session when the retry is rejected too", async () => {
    const requests = mockSpotify(() => unauthorized);

    await expect(request({ url: "/me" })).rejects.toBeInstanceOf(SessionExpiredError);

    expect(requests).toHaveLength(2);
    expect(renewAccessToken).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("keeps the session when the renewal fails for a temporary reason", async () => {
    mockSpotify(() => unauthorized);
    renewAccessToken.mockRejectedValue(new SpotifyError("Network Error"));

    await expect(request({ url: "/me" })).rejects.toThrow("Network Error");

    expect(end).not.toHaveBeenCalled();
  });

  it("reports the message and status of other errors without retrying", async () => {
    const requests = mockSpotify(() => ({
      status: 403,
      data: { error: { status: 403, message: "Insufficient client scope" } }
    }));

    const error = await request({ url: "/me" }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SpotifyError);
    expect(error).toMatchObject({ message: "Insufficient client scope", status: 403 });
    expect(requests).toHaveLength(1);
  });

  it("reports network errors", async () => {
    server.use(http.get("https://api.spotify.com/v1/me", () => HttpResponse.error()));

    const error = await request({ url: "/me" }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SpotifyError);
    expect(error).toMatchObject({ message: "Network Error", status: undefined });
  });
});
