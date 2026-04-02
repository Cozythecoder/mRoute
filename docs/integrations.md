# Integrations

mRoute exposes two integration surfaces:

- OpenAI-compatible HTTP for editors, SDKs, and CLIs that can target a custom base URL
- MCP for agentic tools that connect to external tool servers

## OpenAI-Compatible HTTP

Start the local gateway:

```bash
mroute serve api
```

The gateway listens on `http://127.0.0.1:8787` by default and exposes:

- `GET /v1/models`
- `POST /v1/chat/completions`
- `POST /v1/responses`
- `GET /v1/responses/:id`
- `GET /v1/responses/:id/input_items`

`/v1/models` exposes the executable Models.dev-backed catalog that mRoute can route today.

Use `provider/model` route IDs as the model name, for example:

- `google/gemini-2.5-flash`
- `groq/qwen/qwen3-32b`
- `openrouter/openrouter/free`
- `openai/gpt-5.4-mini`
- `github-models/mistral-ai/ministral-3b`

Current limitation:

- The OpenAI-compatible gateway is non-streaming today. Use `stream: false`.
- `responses` compatibility is text-first today. Tool definitions can inform model selection, but mRoute does not execute OpenAI function tools on your behalf yet.

### VS Code

As of March 25, 2026, VS Code documents custom OpenAI-compatible models in VS Code Insiders 1.104+ through the language-model management flow and the `github.copilot.chat.customOAIModels` setting.

Recommended setup:

1. Run `mroute serve api`
2. In VS Code Insiders, open the language model manager
3. Add a custom OpenAI-compatible model provider
4. Set the endpoint to `http://127.0.0.1:8787/v1`
5. Select an mRoute route ID such as `google/gemini-2.5-flash`

Important behavior from the current VS Code docs:

- Bring-your-own-model currently applies to chat, not inline suggestions
- Some VS Code AI tasks still rely on the Copilot service
- Local or custom models still require a Copilot plan today

## Claude Code

Claude Code's official extension path is MCP, so mRoute integrates there through `@mroute/mcp`.

Build the CLI once:

```bash
pnpm --filter @mroute/cli build
```

Register mRoute as a project-scoped MCP server:

```bash
claude mcp add --scope project --transport stdio mroute -- node /ABSOLUTE/PATH/TO/packages/cli/dist/index.js serve mcp
```

You can also commit a project-scoped config file like [examples/integrations/claude-code/.mcp.json](../examples/integrations/claude-code/.mcp.json).

Once connected, Claude Code can call:

- `list_free_providers`
- `list_free_models`
- `pick_best_model`
- `chat_with_model`

## AI SDK

mRoute works with the AI SDK through an OpenAI-compatible provider. See [examples/integrations/ai-sdk/openai-compatible.ts](../examples/integrations/ai-sdk/openai-compatible.ts).

This is the current best-fit path when you want:

- `generateText()` or similar high-level AI SDK calls
- `provider/model` route IDs
- one local gateway for multiple upstream providers
- access to the executable subset of the Models.dev catalog through one endpoint

## Responses-Compatible Tools

For tools that prefer the OpenAI Responses API shape, point them at the same `http://127.0.0.1:8787/v1` base URL.

Supported routes:

- `POST /v1/responses`
- `GET /v1/responses/:id`
- `GET /v1/responses/:id/input_items`

Recommended when the client is closer to a Codex-style or newer OpenAI SDK integration than a legacy chat-completions client.

Example request:

```bash
curl -sS http://127.0.0.1:8787/v1/responses \
  -H "Content-Type: application/json" \
  -d '{
    "model": "google/gemini-2.5-flash",
    "stream": false,
    "instructions": "Answer briefly.",
    "input": "Say hello from mRoute."
  }'
```

## Generic OpenAI-Compatible Tools

Any tool that accepts a custom OpenAI-compatible base URL can connect to mRoute the same way:

- Base URL: `http://127.0.0.1:8787/v1`
- Model name: an mRoute `provider/model` route ID
- API key: optional on the mRoute side today; some clients may still require a placeholder value in their own UI
- Prefer `chat/completions` for older clients and `responses` for newer OpenAI-style clients.

That covers tools in the same class as OpenCode-compatible model backends and other coding CLIs that support custom OpenAI-compatible providers.
