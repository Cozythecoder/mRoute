#!/bin/bash
# Start mRoute with Docker Compose
# Usage: ./start.sh [mode] [profile]
#   mode: desktop (default) | production | development | server
#   profile: none (default) | mcp | monitoring | full
#
# Examples:
#   ./start.sh                    # Desktop Docker with default services
#   ./start.sh production         # Server deployment
#   ./start.sh desktop monitoring # Desktop with monitoring stack
#   ./start.sh production full    # Full production stack

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

MODE="${1:-desktop}"
PROFILE="${2:-}"

cd "$SCRIPT_DIR"

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${BLUE}╔═══════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║              mRoute Docker Starter                ║${NC}"
echo -e "${BLUE}╚═══════════════════════════════════════════════════╝${NC}"
echo ""

# Check for .env file
if [ ! -f .env ]; then
    echo -e "${YELLOW}No .env file found. Creating from example...${NC}"
    cp .env.example .env 2>/dev/null || cat > .env << 'EOF'
# Required: Set at least one API key
ANTHROPIC_API_KEY=your-anthropic-key-here
OPENAI_API_KEY=your-openai-key-here

# Optional configuration
MROUTE_DEFAULT_PROVIDER=anthropic
MROUTE_CACHE_ENABLED=true
MROUTE_FALLBACK_ENABLED=true
EOF
    echo -e "${YELLOW}Please edit .env with your API keys, then re-run this script.${NC}"
    exit 1
fi

# Check if keys are set
if grep -q "your-anthropic-key-here\|your-openai-key-here" .env; then
    echo -e "${YELLOW}Warning: API keys not configured in .env${NC}"
    echo "Please add your actual API keys to docker/.env"
    exit 1
fi

# Determine compose files and options
COMPOSE_FILES="-f docker-compose.yml"

if [ "$MODE" == "production" ] || [ "$MODE" == "server" ]; then
    echo -e "${BLUE}Mode: Production/Server${NC}"
    COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.prod.yml"
elif [ "$MODE" == "development" ] || [ "$MODE" == "dev" ]; then
    echo -e "${BLUE}Mode: Development${NC}"
    COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.override.yml"
else
    echo -e "${BLUE}Mode: Desktop Docker${NC}"
    # docker-compose.override.yml is loaded automatically
fi

# Profile option
PROFILE_ARG=""
if [ -n "$PROFILE" ]; then
    echo -e "${BLUE}Profile: $PROFILE${NC}"
    PROFILE_ARG="--profile $PROFILE"
fi

# Docker Compose command prefix
COMPOSE_CMD="docker compose $COMPOSE_FILES $PROFILE_ARG"

echo ""
echo -e "${BLUE}Building and starting services...${NC}"
echo "Command: $COMPOSE_CMD up --build -d"
echo ""

# Build and start
eval "$COMPOSE_CMD up --build -d"

# Wait for health checks
echo ""
echo -e "${BLUE}Waiting for services to be healthy...${NC}"
sleep 3

# Check API health
MAX_RETRIES=10
RETRY_COUNT=0
while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
    if curl -s http://localhost:8787/health > /dev/null 2>&1; then
        echo -e "${GREEN}✓ API is healthy${NC}"
        break
    fi
    RETRY_COUNT=$((RETRY_COUNT + 1))
    if [ $RETRY_COUNT -lt $MAX_RETRIES ]; then
        echo "  Waiting for API... ($RETRY_COUNT/$MAX_RETRIES)"
        sleep 2
    fi
done

if [ $RETRY_COUNT -eq $MAX_RETRIES ]; then
    echo -e "${RED}✗ API failed to become healthy${NC}"
    echo "Check logs: docker compose $COMPOSE_FILES logs api"
fi

echo ""
echo -e "${GREEN}✓ mRoute is running!${NC}"
echo ""
echo "Services:"
echo "  API:    http://localhost:8787"
echo "  Web UI: http://localhost:3000"
echo "  Health: http://localhost:8787/health"

if [ "$PROFILE" == "monitoring" ] || [ "$PROFILE" == "full" ]; then
    echo "  Prometheus: http://localhost:9090"
    echo "  Grafana:    http://localhost:3001"
fi

echo ""
echo "Quick test:"
echo "  curl http://localhost:8787/v1/providers"
echo ""
echo "Logs:"
echo "  docker compose $COMPOSE_FILES logs -f"
echo ""
echo "Stop:"
echo "  docker compose $COMPOSE_FILES down"
