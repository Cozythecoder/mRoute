# Adapter Authoring Guide

## Design rules

- Treat `@mroute/core` as the only source of truth for model discovery and selection.
- Use `createAdapterContext()` from `@mroute/adapter-contracts` to inherit the shared semantics.
- Reject explicit models that are not classified as free.
- Keep transport-specific output formatting in the adapter layer, not in core.

## Expected adapter shape

An adapter should be able to:

- list all discovered models
- list free models
- pick a model from `modality`, `tools`, and `minContext`
- execute chat against a validated free model

## Future adapter ideas

- MCP server
- REST API
- browser extension
- framework integrations such as Vercel AI SDK and LangChain
