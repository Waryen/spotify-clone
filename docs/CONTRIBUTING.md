# Contributing

## Branching strategy

- Commit and push directly to `main`: no feature branches, no pull requests.
- CI must remain green: run lint, type check, unit and end-to-end tests locally before pushing
  (`npm run lint`, `npm run typecheck`, `npx vitest run`, `npm run e2e`), and fix a broken build
  before anything else.

## Commit convention

- Commits follow the [commitlint conventional config](https://github.com/conventional-changelog/commitlint/tree/master/%40commitlint/config-conventional):
  `type(scope): subject`, e.g. `feat(playlists): add track removal`.
- Allowed types: `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, `test`.
- The subject is lowercase, written in the imperative mood, without a trailing period, and at most 100 characters long.
- The commit message contains the subject line only: no body, no footer.

## Delivering an issue

- `/deliver <issue>` (Claude Code skill in `.claude/skills/deliver/`) takes a conforming issue through
  TDD, review, a push to `main` and CI, then closes it.
