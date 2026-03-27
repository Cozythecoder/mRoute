# mRoute Architecture

## Core flow

1. Fetch models from the OpenRouter models endpoint.
2. Normalize raw payloads into a stable internal type.
3. Classify free models using zero pricing, `:free`, and `openrouter/free`.
4. Cache results in memory with optional file persistence.
5. Select the best matching model with shared criteria.

## Package roles

- `@mroute/core`: the source of truth for discovery, free classification, and selection.
- `@mroute/adapter-contracts`: transport-neutral adapter interface and free-model validation helpers.
- `mroute`: Node SDK for application use.
- `@mroute/cli`: shell entrypoint for humans and scripts.

## Extension model

Future adapters should depend on `@mroute/core` and `@mroute/adapter-contracts` instead of duplicating provider-specific rules. This keeps free-model behavior consistent across CLI, SDK, REST, MCP, browser, and framework integrations.
