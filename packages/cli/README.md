# mRoute CLI

A comprehensive CLI for multi-provider LLM routing with wizard-based setup, intelligent hooks, and workflow automation. Inspired by ruflo's command structure.

## Installation

### Quick Install

```bash
# Using npm
npm install -g @mroute/cli

# Using yarn
yarn global add @mroute/cli

# Using pnpm
pnpm add -g @mroute/cli
```

### Install Script

```bash
curl -fsSL https://raw.githubusercontent.com/mroute/cli/main/scripts/install.sh | bash
```

## Quick Start

```bash
# Launch interactive wizard
mroute init --wizard

# Or quick init with defaults
mroute init

# Check system status
mroute doctor

# Check AI intelligence status
mroute hooks intelligence --status
```

## Commands

### Core Commands

| Command | Description |
|---------|-------------|
| `init [dir]` | Initialize mRoute project |
| `init --wizard` | Interactive setup wizard |
| `status` | Show system status |
| `doctor` | Run health diagnostics |

### Agent Commands

| Command | Description |
|---------|-------------|
| `agent spawn` | Spawn a new agent |
| `agent list` | List running agents |
| `agent stop <id>` | Stop an agent |

### Hooks & Intelligence

| Command | Description |
|---------|-------------|
| `hooks list` | List configured hooks |
| `hooks enable --intelligence` | Enable AI features |
| `hooks intelligence --status` | Check intelligence status |
| `hooks intelligence train` | Train AI models |

### Workflows

| Command | Description |
|---------|-------------|
| `workflow list` | List workflows |
| `workflow run <id>` | Run a workflow |
| `workflow create <id>` | Create workflow |
| `workflow show <id>` | Show workflow details |

### Memory

| Command | Description |
|---------|-------------|
| `memory init` | Initialize memory |
| `memory store <key> <value>` | Store value |
| `memory retrieve <key>` | Get value |
| `memory search <query>` | Search entries |

### Configuration

| Command | Description |
|---------|-------------|
| `providers list` | List LLM providers |
| `providers test <name>` | Test provider |
| `config get <key>` | Get config value |
| `config set <key> <value>` | Set config value |
| `config set-apikey <provider>` | Set API key |

## Interactive Wizard

The wizard provides step-by-step configuration:

```bash
mroute init --wizard
```

Wizard steps:
1. Select project type (Node.js, Python, MCP, Custom)
2. Choose LLM providers (Anthropic, OpenAI, Ollama)
3. Enter API keys
4. Select features (Hooks, Intelligence, Memory, Workflows)
5. Choose config format (JSON, YAML, TOML)

## Hooks Intelligence

The intelligence system learns from your usage patterns:

```bash
# Check status with recommendations
mroute hooks intelligence --status

# Train models on execution history
mroute hooks intelligence train

# Enable intelligence
mroute hooks enable --intelligence
```

The system provides:
- **Pattern Learning**: Learns from command usage
- **Optimization Score**: Tracks performance improvements
- **Recommendations**: Suggests optimizations based on metrics
- **Metrics**: Execution time, cache hit rate, success rate

## Workflows

Define and execute automated workflows:

```bash
# Create workflow
mroute workflow create deploy

# Run workflow
mroute workflow run deploy

# List all workflows
mroute workflow list
```

## Global Options

| Option | Description |
|--------|-------------|
| `--version, -v` | Show version |
| `--help, -h` | Show help |
| `--verbose, -V` | Enable verbose output |
| `--quiet, -q` | Suppress non-error output |
| `--no-color` | Disable colored output |
| `--json` | Output in JSON format |
| `--config <path>` | Use specific config file |

## Environment Variables

| Variable | Description |
|----------|-------------|
| `ANTHROPIC_API_KEY` | Anthropic API key |
| `OPENAI_API_KEY` | OpenAI API key |
| `OLLAMA_BASE_URL` | Ollama server URL |
| `MROUTE_CONFIG` | Config file path |
| `DEBUG` | Enable debug output |

## Configuration File

Configuration is stored in `.mroute/config.json`:

```json
{
  "version": "1.0.0",
  "providers": [
    {
      "name": "anthropic",
      "enabled": true,
      "priority": 1
    }
  ],
  "hooks": {
    "enabled": true,
    "intelligence": {
      "enabled": true,
      "learningRate": 0.01
    }
  },
  "memory": {
    "backend": "hybrid",
    "enableVectorSearch": true
  }
}
```

## npx Usage

Run without installation:

```bash
# Use latest version
npx @mroute/cli@latest init --wizard

# Use specific version
npx @mroute/cli@0.1.0 status

# Run with ruflo alias
npx ruflo@latest init --wizard
```

## Command Decomposition

Commands follow a hierarchical structure:

```
mroute <command> [subcommand] [action] [options]

Examples:
  mroute hooks intelligence --status
  mroute workflow run default
  mroute config set providers.0.enabled true
```

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Run tests
npm test

# Type check
npm run typecheck

# Lint
npm run lint
```

## License

MIT
