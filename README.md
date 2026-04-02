# mRoute

> Multi-provider LLM routing with AI orchestration, swarms, and agent workflows. Direct API connections.

## What is mRoute?

mRoute is a production-grade LLM routing and orchestration platform that connects directly to AI providers (Anthropic, OpenAI, Google, AWS, etc.) without intermediaries. It goes beyond simple routing to provide **intelligent load balancing**, **automatic failover**, **AI agent swarms**, **workflow orchestration**, and a complete developer toolchain.

### The Problem with Current Solutions

| Solution | Limitations |
|----------|-------------|
| **LiteLLM** | Good for basic proxying, limited orchestration features |
| **Direct SDKs** | Single-provider lock-in, no failover, no cost optimization |
| **LangChain** | Heavy abstraction, complex to productionize |
| **Cloud Proxies** | Rate limits, dependency on third-party services, no custom routing logic |

### mRoute's Approach

```
┌─────────────────────────────────────────────────────────────────┐
│                        mRoute Platform                          │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │  Node    │  │   CLI    │  │   API    │  │   Web    │        │
│  │   SDK    │  │  Tools   │  │  Server  │  │    UI    │        │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘        │
│       └───────────────┴─────────────┴─────────────┘              │
│                         │                                       │
│  ┌──────────────────────┴──────────────────────┐                 │
│  │        Provider Manager + Swarm             │                 │
│  │  (Load Balancing · Failover · Circuit)    │                 │
│  └──────────────────────┬──────────────────────┘                 │
│         ┌──────────────┼──────────────┐                       │
│         ▼              ▼              ▼                       │
│    ┌─────────┐    ┌─────────┐    ┌─────────┐                  │
│    │Anthropic│    │ OpenAI  │    │ Ollama  │    ...more        │
│    └─────────┘    └─────────┘    └─────────┘                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Current Features

### Multi-Provider LLM Routing

**Supported Providers:**
- **Anthropic** (Claude 3.5/3.7 Sonnet, Opus, Haiku)
- **OpenAI** (GPT-4o, GPT-4, GPT-3.5)
- **Google** (Gemini Pro, Flash)
- **AWS Bedrock** (Claude, Llama, Mistral)
- **Google Vertex AI**
- **Cohere**
- **Ollama** (local models)
- **Custom/OpenAI-compatible endpoints**

**Load Balancing Strategies:**
- `priority` — Try Anthropic → OpenAI → others (default)
- `cost-based` — Route to cheapest provider for the request
- `latency-based` — Route to provider with lowest historical latency
- `round-robin` — Cycle through available providers
- `least-loaded` — Pick provider with lowest concurrent load

**Resilience Features:**
- Circuit breaker pattern (opens after 5 failures, resets after 60s)
- Automatic failover with cascade retry
- Per-provider health checks
- Response caching with TTL
- Streaming support with fallback

### AI Orchestration & Swarms

**Agent Swarm System:**
- Deploy multi-agent swarms with configurable topologies (hierarchical, mesh, ring, star)
- Specialized agent types: researcher, coder, analyst, reviewer, architect, debugger, etc.
- Auto-scaling based on CPU utilization and task queue
- Swarm strategies: balanced, specialized, cost-optimized, performance-optimized

**Workflow Engine:**
- Define multi-step workflows with parallel/sequential execution
- Git-triggered workflows (push, PR create/merge)
- Scheduled workflows (cron-like)
- Webhook and API triggers
- Retry policies with exponential backoff

### Developer Toolchain

**CLI (`mroute`):**
```bash
# Core commands
mroute init --wizard              # Interactive project setup
mroute providers                  # List available providers
mroute models                     # List all models
mroute chat "Hello"               # Quick chat
mroute serve api                  # Start API server
mroute serve mcp                  # Start MCP server

# Agent & swarm commands
mroute agent start                # Launch AI agent
mroute swarm create               # Create agent swarm
mroute swarm deploy               # Deploy to cloud
mroute do "refactor auth"         # Execute task with agent

# Code intelligence
mroute review                     # AI code review
mroute ultrareview                # Deep multi-pass review
mroute pr-comments                # Fetch PR comments
mroute subscribe-pr               # Subscribe to PR updates

# Memory & session
mroute memory save "context"      # Save context
mroute session create             # Create chat session
mroute session list               # List sessions
mroute session export             # Export session

# Workflow & automation
mroute workflow run default       # Run workflow
mroute hooks intelligence         # Check AI features
mroute tasks create               # Create background task
mroute tasks list                 # List tasks

# Utilities
mroute web search "query"         # AI-powered web search
mroute web fetch <url>            # Fetch and summarize
mroute search "pattern"           # Fuzzy file search
mroute doctor                     # Health check
mroute cost                       # Show cost summary
```

**Node SDK:**
```typescript
import { MRoute } from "mroute";

const client = new MRoute();
await client.initialize();

// Simple chat
const reply = await client.chat({
  provider: "anthropic",
  model: "claude-3-5-sonnet-20241022",
  messages: [{ role: "user", content: "Hello!" }]
});

// Streaming
for await (const event of client.streamChat({ messages })) {
  if (event.type === "chunk") process.stdout.write(event.content);
}

// List all models across providers
const models = await client.listModels();
// ["anthropic/claude-3-5-sonnet-20241022", "openai/gpt-4o", ...]

// Cost tracking
console.log(`Cost: $${reply.cost?.totalCost}`);
console.log(`Tokens: ${reply.usage.totalTokens}`);
```

**REST API (OpenAI-compatible):**
```bash
# Start server
mroute serve api  # Default: http://127.0.0.1:8787

# List models (OpenAI format)
GET /v1/models

# Chat completions (OpenAI format)
POST /v1/chat/completions
{ "model": "anthropic/claude-3-5-sonnet", "messages": [...] }

# mRoute-specific endpoints
GET  /v1/providers           # List configured providers
POST /v1/chat              # Direct mRoute chat
POST /v1/sessions          # Create session
GET  /v1/tasks             # List background tasks
POST /v1/batch             # Submit batch job
```

**Additional API Capabilities:**
- Session management with persistence
- Task queue with background processing
- Batch job processing
- Notification system
- MCP (Model Context Protocol) support
- LSP (Language Server Protocol) integration
- Voice/WebRTC routes
- Git repository integration
- Plugin system

**Web Dashboard:**
- Runtime and security status
- Provider browsing with model discovery
- Interactive chat interface
- Scenario/workflow inventory
- Session management UI

### Advanced Features

**Circuit Breaker & Resilience:**
```typescript
// Automatic failover happens transparently
try {
  const response = await client.chat({ messages });
  // If provider fails, automatically retries with next available
} catch (error) {
  // Only thrown when all providers exhausted
}
```

**Cost Optimization:**
- Real-time cost tracking per request
- Cost-based routing to minimize spend
- Usage analytics and reporting

**Caching:**
- Response caching with configurable TTL
- Cache key based on message content + parameters
- Automatic cache invalidation

**Tool System:**
- Built-in tool registry
- File tools (read, write, search)
- Web tools (fetch, search)
- Interactive tools (prompts, confirmations)
- Custom tool registration

---

## Quick Start

### Installation

```bash
# Global CLI
npm install -g mroute

# Or with pnpm
pnpm add -g mroute

# Node SDK in project
npm install mroute
```

### Environment Setup

```bash
# Required: at least one provider API key
export ANTHROPIC_API_KEY=sk-ant-...
export OPENAI_API_KEY=sk-proj-...
export GOOGLE_API_KEY=...
export AWS_ACCESS_KEY_ID=...  # For Bedrock

# Optional: local Ollama
export OLLAMA_BASE_URL=http://localhost:11434

# Optional: configuration
export MROUTE_DEFAULT_PROVIDER=anthropic
export MROUTE_LOAD_BALANCING=cost-based  # priority | cost-based | latency-based | round-robin | least-loaded
export MROUTE_FALLBACK_ENABLED=true
export MROUTE_CACHE_ENABLED=true
```

### Usage Examples

**CLI Quick Chat:**
```bash
mroute chat "Explain quantum computing"
mroute chat "Hello" --provider openai --model gpt-4o
```

**Programmatic:**
```typescript
import { MRoute } from "mroute";

const client = await new MRoute().initialize();

// Route automatically based on load balancing strategy
const response = await client.chat({
  messages: [{ role: "user", content: "Hello!" }],
  // provider omitted - uses load balancing
});
```

**With Swarm:**
```bash
# Create a coding swarm
mroute swarm create --topology hierarchical --strategy specialized
mroute swarm add-agent --type coder --name "backend-dev"
mroute swarm add-agent --type reviewer --name "code-reviewer"
mroute swarm deploy

# Execute task with swarm
mroute do "Implement user authentication with JWT" --swarm my-swarm
```

**Workflow Automation:**
```bash
# Create workflow definition
mroute workflow create my-workflow --trigger github_pr

# Run manually
mroute workflow run my-workflow

# Schedule
mroute workflow schedule my-workflow --cron "0 9 * * *"
```

---

## Architecture

### Core Design Principles

1. **Direct Connections** — No intermediary services, connect directly to provider APIs
2. **Automatic Failover** — If one provider fails, seamlessly retry with another
3. **Cost Optimization** — Route to the cheapest provider that meets requirements
4. **Circuit Breakers** — Prevent cascade failures with intelligent health tracking
5. **Provider-Agnostic** — Easy to add new providers; unified interface
6. **Swarm-Native** — Built for multi-agent orchestration from the ground up

### Package Structure

| Package | Install | Description |
|---------|---------|-------------|
| `mroute` | `npm i mroute` | Node SDK — main client |
| `@mroute/core` | Included | Provider management, base implementations |
| `@mroute/cli` | Included | Command-line interface |
| `@mroute/api` | Standalone | REST API server |
| `@mroute/web` | Standalone | Nuxt-based dashboard |
| `@mroute/mcp` | Standalone | MCP server for Claude Code |
| `@mroute/llm-cache` | Standalone | Caching layer |
| `@mroute/nexus` | Standalone | Cloud/swarm types & client |

---

## Comparison with Alternatives

| Feature | mRoute | LiteLLM | Direct SDKs |
|---------|--------|---------|-------------|
| **Direct API** | ✅ Native | ✅ Native | ✅ Native |
| **Multi-provider** | ✅ 8+ providers | ✅ 100+ models | ❌ Single |
| **Load Balancing** | ✅ 5 strategies | ⚠️ Simple | ❌ None |
| **Circuit Breaker** | ✅ Built-in | ❌ | ❌ |
| **Auto-failover** | ✅ Cascade retry | ⚠️ Basic | ❌ Manual |
| **Cost Tracking** | ✅ Per-request | ⚠️ Limited | ❌ |
| **Streaming** | ✅ With fallback | ✅ | ✅ |
| **Agent Swarms** | ✅ Built-in | ❌ | ❌ |
| **Workflow Engine** | ✅ Git triggers | ❌ | ❌ |
| **CLI Toolchain** | ✅ 50+ commands | ⚠️ Limited | ❌ |
| **REST API** | ✅ OpenAI-compatible | ✅ | ❌ |
| **Web Dashboard** | ✅ Nuxt-based | ⚠️ Basic | ❌ |
| **Self-hosted** | ✅ Fully local | ✅ | N/A |
| **Offline/LAN** | ✅ Ollama | ✅ Ollama | ❌ |

---

## Use Cases

### 1. Production LLM Gateway
Build your own routing layer with full control over routing logic, cost optimization, and failover behavior.

```typescript
// Production-grade with all safeguards
const client = new MRoute({
  cache: { enabled: true, ttlMs: 60000 },
});
await client.initialize();
// Automatic circuit breakers, failover, cost tracking enabled
```

### 2. Cost-Optimized Batch Processing
Route cheap queries to Ollama/local models and expensive ones to Claude/GPT based on complexity analysis.

### 3. High-Availability AI Services
Build services that stay up even when major providers have outages. Circuit breakers automatically route around failures.

### 4. AI Agent Teams (Swarms)
Deploy specialized agents that collaborate on complex tasks:
- Researcher agent gathers context
- Coder agent implements
- Reviewer agent validates
- Deployer agent releases

### 5. CI/CD Automation
Git-triggered workflows for:
- Automated code review on PR
- Test generation on feature branches
- Documentation updates on merge

### 6. Local-First Development
Work completely offline with Ollama, then seamlessly scale to cloud providers when needed.

---

## Configuration

### Provider Configuration

| Variable | Description |
|----------|-------------|
| `ANTHROPIC_API_KEY` | Claude models |
| `OPENAI_API_KEY` | GPT models |
| `GOOGLE_API_KEY` | Gemini models |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | Bedrock models |
| `GOOGLE_VERTEX_PROJECT` | Vertex AI |
| `COHERE_API_KEY` | Cohere models |
| `OLLAMA_BASE_URL` | Local models (default: http://localhost:11434) |

### Load Balancing Options

```bash
# Priority-based (default)
export MROUTE_LOAD_BALANCING=priority
# Order: anthropic > openai > google > others

# Cost-based routing
export MROUTE_LOAD_BALANCING=cost-based
# Routes to cheapest provider for each request

# Latency-based
export MROUTE_LOAD_BALANCING=latency-based
# Uses historical response times

# Round-robin
export MROUTE_LOAD_BALANCING=round-robin
# Even distribution across providers

# Least-loaded
export MROUTE_LOAD_BALANCING=least-loaded
# Based on concurrent request count
```

---

## Development

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run tests
pnpm test

# Run everything (lint + typecheck + test + build)
pnpm check

# Build specific package
pnpm --filter @mroute/core build

# Test specific package
pnpm --filter @mroute/core test
```

### MCP Integration for Claude Code

```bash
pnpm --filter @mroute/cli build
claude mcp add --scope project --transport stdio mroute \
  -- node /ABSOLUTE/PATH/TO/packages/cli/dist/index.js serve mcp
```

---

## License

MIT

---

<p align="center">
  <strong>Direct API · Intelligent Routing · AI Orchestration</strong><br>
  <a href="https://github.com/yourusername/mroute">GitHub</a> ·
  <a href="https://docs.mroute.dev">Documentation</a> ·
  <a href="https://discord.gg/mroute">Discord</a>
</p>
