# Release Process

## Versioning

mRoute uses Changesets for package versioning and release notes.

## Flow

1. Run `pnpm changeset` after a user-visible package change.
2. Merge the pull request.
3. Run `pnpm version-packages` when preparing a release.
4. Publish with `pnpm release`.

## First release scope

Only the core package, Node SDK, and CLI are intended for public release in the first milestone. Scaffolds for MCP, REST, web, and Python remain private until implemented.
