#!/bin/bash
# Test script for Docker Compose health checks
# Usage: ./test.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}╔═══════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║           mRoute Docker Health Check                ║${NC}"
echo -e "${BLUE}╚═══════════════════════════════════════════════════╝${NC}"
echo ""

# Check if containers are running
echo "Checking containers..."
CONTAINERS=$(docker compose ps -q 2>/dev/null || echo "")

if [ -z "$CONTAINERS" ]; then
    echo -e "${RED}✗ No containers are running${NC}"
    echo "Start services first: ./start.sh"
    exit 1
fi

# Test API health
echo ""
echo "Testing API health..."
if curl -s http://localhost:8787/health | grep -q "ok\|healthy"; then
    echo -e "${GREEN}✓ API health check passed${NC}"
else
    echo -e "${RED}✗ API health check failed${NC}"
    echo "  curl http://localhost:8787/health"
    exit 1
fi

# Test API providers endpoint
echo ""
echo "Testing API providers..."
PROVIDERS=$(curl -s http://localhost:8787/v1/providers)
if [ -n "$PROVIDERS" ] && [ "$PROVIDERS" != "{}" ] && [ "$PROVIDERS" != "[]" ]; then
    echo -e "${GREEN}✓ API providers endpoint responding${NC}"
    echo "  Response: $(echo $PROVIDERS | head -c 100)"
else
    echo -e "${YELLOW}! API providers endpoint returned empty${NC}"
fi

# Test Web UI
echo ""
echo "Testing Web UI..."
if curl -s -o /dev/null -w "%{http_code}" http://localhost:3000 | grep -q "200\|301\|302"; then
    echo -e "${GREEN}✓ Web UI is accessible${NC}"
else
    echo -e "${YELLOW}! Web UI check returned non-200 status${NC}"
fi

# Test Redis (if running)
echo ""
echo "Testing Redis..."
if docker compose exec -T redis redis-cli ping 2>/dev/null | grep -q "PONG"; then
    echo -e "${GREEN}✓ Redis is responding${NC}"
else
    echo -e "${YELLOW}! Redis check failed or not running${NC}"
fi

# Container resource usage
echo ""
echo "Container resource usage:"
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}" 2>/dev/null || echo "  (stats not available)"

echo ""
echo -e "${GREEN}All checks completed!${NC}"
