// The commit convention of docs/CONTRIBUTING.md.
export default {
  extends: ["@commitlint/config-conventional"],
  // By default, commitlint accepts generated messages such as `Revert "…"` as they are.
  defaultIgnores: false,
  rules: {
    "subject-case": [2, "always", "lower-case"],
    "body-empty": [2, "always"],
    "footer-empty": [2, "always"]
  }
};
