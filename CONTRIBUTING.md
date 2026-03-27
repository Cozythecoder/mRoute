# Contributing to mRoute

## Ground rules

- Keep official adapters free-model only.
- Reuse `@mroute/core` for discovery and selection instead of reimplementing model logic.
- Preserve transport-neutral contracts in `@mroute/adapter-contracts`.
- Add tests for every behavior change in core, SDK, or CLI packages.

## Local workflow

```bash
pnpm install
pnpm check
```

Use Changesets for versioned package changes:

```bash
pnpm changeset
```

## Pull requests

- Describe the user-visible change and affected packages.
- Include tests or explain why tests were not added.
- Keep scaffolds minimal if a package is not yet feature-complete.
- Avoid broad refactors unrelated to the change being proposed.
