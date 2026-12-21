# Architecture guidelines

High-level rules every change in this codebase must follow.

## Stack

React (function components), TypeScript, Redux Toolkit, redux-saga, TanStack Router,
Tailwind CSS with Radix primitives, Vite and Vitest.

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
  it shows so and disables what depends on them; if a page fails, it shows an error with a retry.

## Design system

- Built with atomic design (atoms, molecules, organisms) using Tailwind and Radix for accessibility.
- Components are presentational: they receive data and variants through props and expose callbacks.
- Visual primitives (colors, typography, spacing, radius) are design tokens; no hard-coded values.
- Styling lives in the design system only, and supports light and dark themes.

## Testing

- Critical paths and user flows are covered by end-to-end tests with Playwright: every required
  feature, plus optimistic rollback, token refresh and URL-driven navigation.
- End-to-end tests run against a mocked Spotify API with a pre-authenticated session, so they are
  deterministic and independent of a real account. They live in `e2e/` and import `test` and
  `expect` from `e2e/fixtures.ts`, which provides that session and refuses unmocked API calls.
- Everything else is covered by unit tests with Vitest, focused on logic: state, side effects,
  API mapping and interactive design system components. Purely presentational code needs no tests.
- Unit and end-to-end tests mock Spotify with the same fixtures and `msw` handlers, in
  `src/testing`. Unit tests render components with its `renderWithProviders`.
- CI runs lint and format check, type check, unit and end-to-end tests in parallel on every push to
  `main`.
