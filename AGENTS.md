# AGENTS.md

@README.md
@CONTRIBUTING.md

## Generated Actions

Do not include `dist/` or `.github/actions/release-train/dist/` changes in pull request commits. Pull request workflows build the actions from source, and semantic-release commits the generated files when publishing.

New local-action integration workflows must run `./.github/actions/package` after checkout and before `uses: ./`.

## Validation

Run `bun format-check`, `bun tsc`, `bun lint`, `bun test`, and `bun package` before opening a pull request.
