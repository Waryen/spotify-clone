# Architecture guidelines

High-level rules every change in this codebase must follow.

## Stack

React (function components), TypeScript, Redux Toolkit, redux-saga, TanStack Router,
Tailwind CSS with Radix primitives, Vite and Playwright.

## Layers

| Layer        | Folder            | Responsibility                                                   |
| ------------ | ----------------- | ---------------------------------------------------------------- |
| Pages        | `src/routes`      | Orchestrate features and render the design system                |
| Features     | `src/containers`  | Business logic: state, side effects and hooks; no components     |
| Services     | `src/services`    | Communication with the Spotify API                               |
| Design system | `src/ui`         | Pure, reusable UI components and design tokens                   |

Dependencies only flow downward: pages use features and the design system, features use
services. The design system knows nothing about the rest of the application, and features
expose a public API that other layers must go through.

## C4 diagram

[c4-diagram.html](c4-diagram.html) describes the solution design as an interactive, read-only
[C4 diagram](https://c4model.com). Open it in a browser: it is one self-contained file. It starts at
the system context (C1), and a click on a box goes deeper: containers (C2), components (C3), then
code (C4). In C4, a container is something that runs or keeps data, not a folder of
`src/containers`: those are components.

The diagram must always match the codebase:

- It is generated from `src` by `npm run c4`. Never edit the HTML file by hand.
- Run `npm run c4` after any change in `src`, and commit the diagram with the change.
- What the code cannot say (names, descriptions, external systems, why a component uses another one)
  is in `scripts/c4/model.ts`. Update it when a responsibility or a design decision changes. The
  command fails, and says what to correct, when a module, a relation or an external system is missing
  from it or no longer exists.

## Routing

- The app is a client-side SPA routed with TanStack Router.
- Navigational state (selected playlist, search query, sorting) lives in the URL.
- Data fetching is not done by the router: it belongs to the features.

## State and side effects

- Server data and request status live in Redux; ephemeral UI state stays local to components.
- Sagas are the only place where side effects happen.
- Mutations are optimistic and roll back on failure.
- Errors and meaningful successes are reported to the user with toasts.

## API

- The Spotify API is accessed through a single typed client; the rest of the app works with
  domain models, never raw API responses.
- An expired token is refreshed once and the request retried; if that fails, the user logs in again.
- Every list of items is paginated: features fetch one page at a time and load the next one as the
  user scrolls. No feature fetches a list in full before showing it.
- Exception: when a feature needs a whole list to decide what it shows (e.g. which search results
  a playlist already contains, as Spotify has no endpoint to check it), it may load the list's
  remaining pages in the background, one at a time, once the first one is shown. While they load,
  it shows so, and what depends on them is either disabled or deferred: the user's choice is accepted,
  shown as waiting, and applied once they are all in. If a page fails, it shows an error with a retry,
  and what was deferred keeps waiting.

## Design system

- Built with atomic design (atoms, molecules, organisms) using Tailwind and Radix for accessibility.
- Components are presentational: they receive data and variants through props and expose callbacks.
- Visual primitives (colors, typography, spacing, radius) are design tokens; no hard-coded values.
- Styling lives in the design system only, and supports light and dark themes.

## Testing

- The project is tested with end-to-end tests only, written with Playwright: no unit tests are
  added. They cover every user flow, plus optimistic rollback, token refresh, URL-driven
  navigation and the errors a user sees when Spotify fails.
- End-to-end tests run against a mocked Spotify API with a pre-authenticated session, so they are
  deterministic and independent of a real account. They live in `e2e/` and import `test` and
  `expect` from `e2e/fixtures.ts`, which provides that session and refuses unmocked API calls.
- They mock Spotify with the fixtures and `msw` handlers in `src/testing`, and override them with
  `page.route` where a test needs another answer.
- CI runs lint and format check, type check and end-to-end tests in parallel on every push to
  `main`.
