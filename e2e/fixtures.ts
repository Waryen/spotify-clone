import { expect, type Page, type Request, type Route, test as base } from "@playwright/test";
import { getResponse } from "msw";

import { createError, createSpotify, type Spotify } from "../src/testing/fixtures";
import { createHandlers } from "../src/testing/handlers";

export { expect };

export const ACCESS_TOKEN = "e2e-access-token";

/** What the tests find in the page, and do in it. */
const createApp = (page: Page) => {
  const main = page.getByRole("main");
  const library = page.getByRole("complementary", { name: "Your Library" });
  return {
    main,
    /** The heading of the page. A dialog hides it from screen readers, but not from here. */
    heading: page.getByRole("heading", { level: 1, includeHidden: true }),
    /** Says that the page loads something. */
    status: main.getByRole("status"),
    table: main.getByRole("table"),
    /** Of the tracks in the page. Only those near the view are. */
    titles: main.getByRole("rowheader"),
    library,
    /** Of the playlists in the library. */
    links: library.getByRole("navigation", { name: "Playlists" }).getByRole("link"),
    dialog: page.getByRole("dialog"),
    toasts: page.getByRole("region", { name: /notifications/i }),
    /** A button of the main area. */
    button: (name: string | RegExp) => main.getByRole("button", { name }),
    search: async (query: string) => {
      await page.getByRole("searchbox", { name: "Search for tracks" }).fill(query);
      await page.keyboard.press("Enter");
    }
  };
};

export type App = ReturnType<typeof createApp>;

type Interception = {
  /** The error the calls fail with. Otherwise they are answered as usual. */
  status?: number;
  /** Whether the answers wait for the interception to stop. */
  held?: boolean;
  /** Only the first call is intercepted. */
  once?: boolean;
};

/**
 * What the mocked Spotify holds, and what the app asked it. In these methods a call is written as
 * `GET /me/playlists?offset=50`: the search params that are left out can have any value.
 */
export type MockedSpotify = Spotify & {
  /** Makes calls wait or fail. Returns a function that answers those held, and stops. */
  intercept: (call: string, interception: Interception) => Promise<() => void>;
  /** The bodies of the calls made so far. */
  bodies: (call: string) => unknown[];
  /**
   * The distinct offsets asked for so far: in development, strict mode asks for the first tracks
   * twice.
   */
  offsets: (call: string) => number[];
};

const matches = (request: Request, call: string) => {
  const [method, path] = call.split(" ");
  const expected = new URL(`https://api.spotify.com/v1${path}`);
  const { origin, pathname, searchParams } = new URL(request.url());
  return (
    request.method() === method &&
    origin + pathname === expected.origin + expected.pathname &&
    [...expected.searchParams].every(([name, value]) => searchParams.get(name) === value)
  );
};

/**
 * End-to-end tests run against a mocked Spotify API with a pre-authenticated session
 * (docs/ARCHITECTURE.md, Testing). Every page starts with a stored token that does not expire
 * during the test, and no request reaches the real Spotify servers. The API answers with the
 * handlers of src/testing, which a test overrides with `spotify.intercept` or `page.route`.
 * A call that nothing answers fails the test, even if the app handles the error.
 */
export const test = base.extend<{ spotify: MockedSpotify; app: App }>({
  spotify: [
    async ({ page }, use) => {
      const state = createSpotify();
      const handlers = createHandlers(state);
      const requests: Request[] = [];
      const answers: Promise<void>[] = [];
      const unmocked: string[] = [];
      page.on("request", (request) => requests.push(request));

      await page.addInitScript((token) => {
        localStorage.setItem("access_token", token);
        localStorage.setItem("refresh_token", "e2e-refresh-token");
        localStorage.setItem("expires_at", String(Date.now() / 1000 + 3600));
      }, ACCESS_TOKEN);

      const answer = async (route: Route) => {
        const request = route.request();
        const response = await getResponse(
          handlers,
          new Request(request.url(), {
            method: request.method(),
            headers: request.headers(),
            body: request.postData()
          })
        );
        if (!response) unmocked.push(`${request.method()} ${request.url()}`);
        await route
          .fulfill({
            status: response?.status ?? 501,
            headers: Object.fromEntries(response?.headers ?? []),
            body: await response?.text()
          })
          // The app may have given up on this request.
          .catch(() => {});
      };
      await page.route(/^https:\/\/(api|accounts)\.spotify\.com\//, (route) => {
        answers.push(answer(route));
        return answers.at(-1);
      });

      const intercept = async (call: string, { status, held, once }: Interception) => {
        const { promise: stopped, resolve } = Promise.withResolvers<void>();
        let isActive = true;
        const stop = () => {
          isActive = false;
          resolve();
        };
        await page.route("https://api.spotify.com/**", async (route) => {
          if (!isActive || !matches(route.request(), call)) return route.fallback();
          if (once) isActive = false;
          if (held) await stopped;
          if (!status) return route.fallback();
          return route
            .fulfill({ status, json: createError(status, "Mocked failure") })
            .catch(() => {});
        });
        return stop;
      };
      const find = (call: string) => requests.filter((request) => matches(request, call));

      await use(
        Object.assign(state, {
          intercept,
          bodies: (call: string) => find(call).map((request) => request.postDataJSON()),
          offsets: (call: string) => [
            ...new Set(find(call).map((r) => Number(new URL(r.url()).searchParams.get("offset"))))
          ]
        })
      );

      // A call made at the very end of the test may still be waiting for its answer.
      await Promise.all(answers);
      expect(unmocked, "Spotify calls with no mock").toEqual([]);
    },
    { auto: true }
  ],
  app: ({ page }, use) => use(createApp(page))
});
