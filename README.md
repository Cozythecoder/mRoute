# mRoute

mRoute is a free, open-source toolkit for multi-provider routing, local agent runtime state, and scenario workflows across free tiers and executable AI model routes.

It now supports four complementary surfaces:

- live OpenRouter free-model discovery
- full Models.dev catalog import with `provider/model` IDs
- executable routing for OpenAI-compatible providers plus mRoute's existing free-tier picker
- local runtime state, scenario lab workflows, and tool-friendly gateway surfaces

## What ships in this repo today

- `@mroute/core`: OpenRouter discovery, Models.dev import, free-tier provider catalog, normalization, caching, and capability-first model picking
- `mroute`: Node SDK for routing, approvals, runtime state, chat execution, and scenario workflows
- `@mroute/cli`: `mroute` CLI for `providers`, `models`, `list`, `pick`, `chat`, `serve`, and scenarios
- `@mroute/api`: REST API for browser clients, runtime inspection, hosted deployments, and OpenAI-compatible integrations
- `@mroute/mcp`: MCP server for assistant runtimes, routing, cache, and scenario tools
- `@mroute/llm-cache`: pluggable cache backends plus Redis and LMCache-aware configuration
- `@mroute/scenario-engine`: persona generation, simulation, reporting, and persona chat
- `@mroute/web`: browser workbench for runtime status, discovery, and chat
- `@mroute/docs`: static docs site for contributors and users
- `@mroute/sdk-python`: Python SDK package

## Quick start

```bash
pnpm install
pnpm build
pnpm test
```

### Node SDK

```ts
import { MRoute } from "mroute";

const client = new MRoute({
  apiKey: process.env.OPENROUTER_API_KEY
});

const models = await client.listFreeModels();
const runtime = await client.getSecureStatus();
const reply = await client.chat({
  messages: [{ role: "user", content: "Hello from mRoute" }]
});

console.log(models[0]?.id);
console.log(runtime.mode);
console.log(reply.choices[0]?.message.content);
```

### CLI

```bash
mroute config init
mroute providers
mroute providers --executable-only
mroute models --provider google
mroute models --provider openai
mroute list
mroute list --provider groq
mroute pick --vision --tools
GEMINI_API_KEY=... mroute run "hello"
OPENROUTER_API_KEY=... mroute chat "hello"
GEMINI_API_KEY=... mroute chat "hello" --model google/gemini-2.5-flash
GROQ_API_KEY=... mroute chat "hello" --model groq/qwen/qwen3-32b
OPENAI_API_KEY=... mroute chat "hello" --model openai/gpt-5.4-mini
GITHUB_TOKEN=... mroute chat "hello" --model github-models/mistral-ai/ministral-3b
mroute serve api
mroute serve mcp
mroute init my-app --template node
npx create-mroute my-app --template node
MROUTE_STATE_DIR=/tmp/mroute-state mroute scenario create --title "Council" --requirement "Model a budget dispute" --seed "Alice is mayor. Bob runs the port. Carol leads the union."
```

### Config

`mroute.json` gives the repo a stable default model and provider config surface inspired by tools like OpenCode:

```json
{
  "$schema": "https://mroute.dev/config.schema.json",
  "model": "google/gemini-2.5-flash",
  "provider": {
    "google": {
      "apiKeyEnv": "GEMINI_API_KEY"
    },
    "groq": {
      "apiKeyEnv": "GROQ_API_KEY"
    }
  },
  "server": {
    "api": {
      "host": "127.0.0.1",
      "port": 8787
    }
  }
}
```

With that in place, `mroute run "hello"` can use the configured default route automatically.

## Editor And CLI Integrations

mRoute now exposes two connection surfaces:

- OpenAI-compatible HTTP via `mroute serve api`
- MCP via `mroute serve mcp`

The API surface includes:

- `GET /v1/models`
- `POST /v1/chat/completions`

This is the easiest way to plug mRoute into tools that already know how to talk to OpenAI-compatible backends. `/v1/models` now returns the executable Models.dev-backed catalog, not only the free subset.

### Start the gateway

```bash
mroute serve api
curl http://127.0.0.1:8787/v1/models
```

### VS Code

As of March 25, 2026, VS Code documents custom OpenAI-compatible model support in VS Code Insiders 1.104+ through the language model manager and the `github.copilot.chat.customOAIModels` setting. Point the base URL at `http://127.0.0.1:8787/v1` and choose any mRoute route ID such as `google/gemini-2.5-flash` or `groq/qwen/qwen3-32b`.

### Claude Code

Claude Code's official integration path is MCP. Start or register mRoute as an MCP server:

```bash
claude mcp add --scope project --transport stdio mroute -- node /ABSOLUTE/PATH/TO/packages/cli/dist/index.js serve mcp
```

Or check in a project-scoped `.mcp.json` like the example in [examples/integrations/claude-code/.mcp.json](./examples/integrations/claude-code/.mcp.json).

### AI SDK And Other OpenAI-Compatible Tools

Use any OpenAI-compatible client against `http://127.0.0.1:8787/v1` and pass `provider/model` route IDs as the model name. A complete AI SDK example is in [examples/integrations/ai-sdk/openai-compatible.ts](./examples/integrations/ai-sdk/openai-compatible.ts).

### Notes

- The OpenAI-compatible surface is non-streaming today. Send `stream: false`.
- mRoute route IDs follow the same `provider/model` shape used by Models.dev and OpenCode.
- `mroute models` exposes the full imported catalog, while `mroute list` stays free-model-focused.
- Claude Code integration is MCP-first because Anthropic officially documents MCP for Claude Code tool connectivity.

## Runtime And Scenario Lab

- Runtime state is local and inspectable: sessions, approvals, media, plugins, channels, nodes, cache, and security policy all live under the mRoute state root.
- Set `MROUTE_STATE_DIR` to override the default state root for local runs, CI, or isolated testing.
- The scenario engine is local-first:
  - create a project from seed material
  - build personas and a world model
  - run simulation rounds
  - generate a report
  - chat with the resulting personas

Example:

```bash
MROUTE_STATE_DIR=/tmp/mroute-state mroute scenario create \
  --title "Council" \
  --requirement "Model a city budget dispute." \
  --seed "Alice is mayor. Bob runs the port. Carol leads the union."

mroute scenario build <project-id>
mroute scenario run <project-id> --rounds 2
mroute scenario report <run-id>
mroute scenario ask <run-id> <persona-id> "What do you want next?"
```

## Catalog And Execution

- `mroute models` imports the full Models.dev catalog.
- `mroute list` and `pick` remain free-tier-first and use mRoute's routing rules.
- Explicit `provider/model` chat can execute against:
  - mRoute's built-in providers such as `openrouter`, `google`, `groq`, and `alibaba`
  - Models.dev providers that publish an OpenAI-compatible endpoint
- Catalog-only providers still appear in the catalog even when mRoute cannot execute them directly yet.

Notes:

- mRoute uses `provider/model` route IDs in the same style documented by OpenCode and Models.dev.
- The CLI now exposes a broader tool surface: config, providers, models, run, chat, scenarios, API serve, and MCP serve.
- Not every provider has the same free-tier shape. Some are ongoing free tiers, some are rate-limited included usage, and some are time-limited or monthly credits.

## Current Scope

- Browser UI currently covers runtime status, provider/model browsing, free-model discovery, best-model picking, live chat, and scenario inventory.
- Scenario creation, simulation, reporting, persona chat, and approval handling are available in the SDK, CLI, API, and MCP surface.
- The local gateway exposes `GET /v1/models` and `POST /v1/chat/completions` plus runtime/status endpoints such as `/runtime`, `/sessions`, `/approvals`, `/scenarios`, and `/cache`.

## Current Security Scope

- `standard` mode is the easy default and does not require extra sandbox dependencies.
- `secure` mode currently enforces:
  - outbound host approvals
  - filesystem path approvals for runtime file operations
  - shell policy enforcement through the runtime shell wrapper
- `secure` mode is not a full container or kernel sandbox yet. It is runtime policy enforcement, not full host isolation.

## Free-tier reality check

The OpenRouter free-model pool is usable, but it is not uniformly stable. mRoute is designed to surface that reality instead of hiding it.

![mRoute free model reliability study](./apps/web/src/assets/rate-limit-study.svg)

- Official OpenRouter free-tier docs currently describe `20 RPM`, `50/day` for a fresh account, and `1000/day` after buying at least `$10` credits.
- Our live sweep on `2026-03-27` tested `27` current free models with one math prompt and one code prompt each.
- `2` models passed both prompts; most failures came from rate limits, provider errors, privacy restrictions, or timeouts.

See [Rate limit study](./docs/rate-limit-study.md).

## Repo layout

```text
packages/
  core/
  sdk-node/
  cli/
  adapter-contracts/
  create-mroute/
  llm-cache/
  mcp/
  scenario-engine/
  sdk-python/
apps/
  docs/
  api/
  web/
examples/
  node/
  nextjs/
  python/
```

## Guides

- [Architecture](./docs/architecture.md)
- [Adapter authoring](./docs/adapter-authoring.md)
- [Local development](./docs/development.md)
- [Integrations](./docs/integrations.md)
- [Release process](./docs/release.md)
- [Contributing](./CONTRIBUTING.md)

## License

[MIT](./LICENSE)
