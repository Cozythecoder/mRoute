#!/bin/bash
# mRoute verification script
# Validates installation and configuration

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

checks_passed=0
checks_failed=0

check() {
    if [ $? -eq 0 ]; then
        echo -e "${GREEN}✓${NC} $1"
        ((checks_passed++))
    else
        echo -e "${RED}✗${NC} $1"
        ((checks_failed++))
    fi
}

warn() {
    echo -e "${YELLOW}⚠${NC} $1"
}

info() {
    echo -e "${BLUE}ℹ${NC} $1"
}

echo ""
echo "╔═══════════════════════════════════════════════════╗"
echo "║              mRoute Verification                    ║"
echo "╚═══════════════════════════════════════════════════╝"
echo ""

# Check Node.js version
node --version > /dev/null 2>&1
check "Node.js installed ($(node --version 2>/dev/null || echo 'N/A'))"

# Check package managers
if command -v pnpm &> /dev/null; then
    check "pnpm installed ($(pnpm --version))"
elif command -v npm &> /dev/null; then
    check "npm installed ($(npm --version))"
else
    check "Package manager (pnpm or npm)"
fi

# Check mRoute CLI
if command -v mroute &> /dev/null; then
    check "mroute command in PATH"
    mroute --help > /dev/null 2>&1
    check "mroute executable"
else
    check "mroute command in PATH"
    warn "Add ~/.local/bin to your PATH"
fi

# Check API keys
echo ""
info "API Keys:"

if [ -n "$ANTHROPIC_API_KEY" ]; then
    check "ANTHROPIC_API_KEY set"
else
    warn "ANTHROPIC_API_KEY not set"
fi

if [ -n "$OPENAI_API_KEY" ]; then
    check "OPENAI_API_KEY set"
else
    warn "OPENAI_API_KEY not set"
fi

if [ -n "$OLLAMA_BASE_URL" ]; then
    check "OLLAMA_BASE_URL set ($OLLAMA_BASE_URL)"
else
    info "OLLAMA_BASE_URL not set (optional)"
fi

# Check agents
echo ""
info "Agents:"
for agent in architect coder reviewer security-architect tester devops; do
    if [ -f "$(dirname "$0")/../agents/${agent}.yaml" ] || [ -f "$HOME/.mroute/agents/${agent}.yaml" ]; then
        check "${agent} agent configured"
    else
        warn "${agent} agent not found"
    fi
done

# Check plugins
echo ""
info "Plugins:"
if [ -d "$(dirname "$0")/../plugin" ] || [ -d "$HOME/.mroute/plugin" ]; then
    check "Plugin system installed"
else
    warn "Plugin system not found"
fi

# Summary
echo ""
echo "═══════════════════════════════════════════════════"
echo ""
if [ $checks_failed -eq 0 ]; then
    echo -e "${GREEN}All checks passed!${NC} ($checks_passed passed)"
    echo ""
    echo "Quick test:"
    echo "  mroute providers"
    exit 0
else
    echo -e "${YELLOW}Some checks failed.${NC} ($checks_passed passed, $checks_failed failed)"
    echo ""
    echo "Fix issues and re-run:"
    echo "  $(basename "$0")"
    exit 1
fi
