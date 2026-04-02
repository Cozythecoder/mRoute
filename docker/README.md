# Quick Start

## Docker Compose (Recommended)

### Desktop Docker (Local Development)

```bash
# 1. Clone the repo
cd /path/to/mroute

# 2. Set environment variables
cd docker
cp .env .env.local
# Edit .env.local with your API keys

# 3. Start with Docker Compose
docker-compose up -d

# 4. Access the services
open http://localhost:3000  # Web UI
open http://localhost:8787    # API
curl http://localhost:8787/health

# 5. View logs
docker-compose logs -f api
docker-compose logs -f web

# 6. Stop services
docker-compose down
```

### Server Deployment (Production)

```bash
# 1. Set environment variables
export ANTHROPIC_API_KEY=sk-ant-...
export OPENAI_API_KEY=sk-proj-...

# 2. Start with production overrides
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# 3. Or use the convenience script
cd docker
./start.sh production

# 4. Include monitoring stack
docker-compose -f docker-compose.yml -f docker-compose.prod.yml --profile monitoring up -d

# 5. Run health check
./test.sh
```

### Development Mode (Hot Reload)

```bash
# Use the override file for development features
docker-compose -f docker-compose.yml -f docker-compose.override.yml up -d

# Or start specific services
docker-compose up -d api redis
docker-compose up -d web
docker-compose up -d mcp  # Interactive MCP server
```

## Available Profiles

| Profile | Services | Use Case |
|---------|----------|----------|
| (none) | api, web, redis | Standard deployment |
| `mcp` | + mcp server | Claude Code integration |
| `cli` | + cli tools | Interactive CLI container |
| `monitoring` | + prometheus + grafana | Metrics and dashboards |
| `full` | + mcp + monitoring | Everything |

```bash
# Start with monitoring
docker-compose --profile monitoring up -d

# Start with MCP server
docker-compose --profile mcp up -d
```

## Files

| File | Purpose |
|------|---------|
| `docker-compose.yml` | Base configuration (works standalone) |
| `docker-compose.override.yml` | Desktop Docker optimizations |
| `docker-compose.prod.yml` | Server deployment overrides |
| `.env` | Environment variables template |
| `Dockerfile.api` | API server image |
| `Dockerfile.web` | Web UI image |
| `Dockerfile.mcp` | MCP server image |

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `ANTHROPIC_API_KEY` | Yes* | - | Claude API access |
| `OPENAI_API_KEY` | Yes* | - | GPT fallback |
| `MROUTE_DEFAULT_PROVIDER` | No | `anthropic` | Default LLM provider |
| `MROUTE_LOAD_BALANCING` | No | `priority` | Routing strategy |
| `MROUTE_CACHE_ENABLED` | No | `true` | Response caching |
| `MROUTE_FALLBACK_ENABLED` | No | `true` | Auto-failover |
| `MROUTE_LOG_LEVEL` | No | `info` | Logging verbosity |
| `MROUTE_RATE_LIMIT_ENABLED` | No | `true` | Rate limiting |

*At least one API key is required

## API Endpoints

- `GET /health` - Health check
- `GET /v1/providers` - List available providers
- `GET /v1/models` - List all models
- `POST /v1/chat/completions` - OpenAI-compatible chat
- `POST /v1/chat` - Native chat endpoint

## Troubleshooting

```bash
# Check service status
docker-compose ps

# View logs for a service
docker-compose logs -f api

# Restart a service
docker-compose restart api

# Shell into container
docker-compose exec api /bin/sh

# Clean up everything
docker-compose down -v
```
