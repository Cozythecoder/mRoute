#!/bin/bash
# mRoute Installation Script
# One-line install: curl -fsSL https://.../install.sh | bash

set -e

MROUTE_VERSION="${MROUTE_VERSION:-0.1.0}"
INSTALL_DIR="${INSTALL_DIR:-$HOME/.mroute}"
BIN_DIR="${BIN_DIR:-$HOME/.local/bin}"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log() {
    echo -e "${BLUE}[mRoute]${NC} $1"
}

warn() {
    echo -e "${YELLOW}[mRoute]${NC} $1"
}

error() {
    echo -e "${RED}[mRoute]${NC} $1"
}

success() {
    echo -e "${GREEN}[mRoute]${NC} $1"
}

# Check for required dependencies
check_deps() {
    log "Checking dependencies..."

    if ! command -v node &> /dev/null; then
        error "Node.js is required but not installed."
        echo "Install from https://nodejs.org/ (version 18+)"
        exit 1
    fi

    NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VERSION" -lt 18 ]; then
        error "Node.js 18+ required. Found: $(node --version)"
        exit 1
    fi

    if ! command -v pnpm &> /dev/null && ! command -v npm &> /dev/null; then
        error "Package manager required (pnpm or npm)"
        exit 1
    fi

    success "Dependencies OK"
}

# Install mRoute
install_mroute() {
    log "Installing mRoute v${MROUTE_VERSION}..."

    # Create directories
    mkdir -p "$INSTALL_DIR"
    mkdir -p "$BIN_DIR"

    # Clone or download
    if command -v git &> /dev/null; then
        log "Cloning repository..."
        if [ -d "$INSTALL_DIR/.git" ]; then
            cd "$INSTALL_DIR" && git pull
        else
            git clone --depth 1 https://github.com/mroute/mroute.git "$INSTALL_DIR"
        fi
    else
        error "Git is required for installation"
        exit 1
    fi

    # Build
    cd "$INSTALL_DIR"
    log "Installing dependencies..."

    if command -v pnpm &> /dev/null; then
        pnpm install
        log "Building packages..."
        pnpm build
    else
        npm install
        log "Building packages..."
        npm run build
    fi

    # Create symlinks
    log "Creating symlinks..."
    ln -sf "$INSTALL_DIR/bin/mroute.js" "$BIN_DIR/mroute"
    ln -sf "$INSTALL_DIR/bin/mroute-agent.js" "$BIN_DIR/mroute-agent"
    ln -sf "$INSTALL_DIR/bin/mroute-swarm.js" "$BIN_DIR/mroute-swarm"

    # Add to PATH if needed
    if [[ ":$PATH:" != *":$BIN_DIR:"* ]]; then
        warn "Add to your shell profile:"
        echo "  export PATH=\"$BIN_DIR:\$PATH\""
    fi

    success "Installation complete!"
}

# Configure environment
configure_env() {
    log "Configuration guide:"

    echo ""
    echo "Set up API keys in your shell profile (~/.bashrc, ~/.zshrc, etc.):"
    echo ""
    echo "  # Anthropic (Claude)"
    echo "  export ANTHROPIC_API_KEY=sk-ant-..."
    echo ""
    echo "  # OpenAI (GPT)"
    echo "  export OPENAI_API_KEY=sk-proj-..."
    echo ""
    echo "  # Optional: Local models via Ollama"
    echo "  export OLLAMA_BASE_URL=http://localhost:11434"
    echo ""
    echo "  # Optional: Default provider preference"
    echo "  export MROUTE_DEFAULT_PROVIDER=anthropic"
    echo ""

    # Check if any keys are already set
    if [ -z "$ANTHROPIC_API_KEY" ] && [ -z "$OPENAI_API_KEY" ]; then
        warn "No API keys detected. Set at least one to use mRoute."
    else
        success "Found API keys in environment ✓"
    fi
}

# Print usage info
print_usage() {
    echo ""
    success "mRoute is ready!"
    echo ""
    echo "Quick start:"
    echo "  mroute providers              # List available providers"
    echo "  mroute chat 'Hello'           # Chat with default provider"
    echo "  mroute-agent coder 'Fix bug'  # Use specific agent"
    echo "  mroute-swarm 'Build API'      # Run multi-agent workflow"
    echo ""
    echo "Documentation: https://mroute.dev/docs"
}

# Main
main() {
    echo ""
    echo "╔═══════════════════════════════════════════════════╗"
    echo "║              mRoute Installer v${MROUTE_VERSION}              ║"
    echo "║                                                   ║"
    echo "║  Multi-provider LLM routing with agent swarms     ║"
    echo "╚═══════════════════════════════════════════════════╝"
    echo ""

    # Parse flags
    while [[ $# -gt 0 ]]; do
        case $1 in
            --version)
                echo "$MROUTE_VERSION"
                exit 0
                ;;
            --dir)
                INSTALL_DIR="$2"
                shift 2
                ;;
            --bin-dir)
                BIN_DIR="$2"
                shift 2
                ;;
            --help)
                echo "Usage: install.sh [options]"
                echo ""
                echo "Options:"
                echo "  --version       Show version"
                echo "  --dir PATH      Install directory (default: ~/.mroute)"
                echo "  --bin-dir PATH  Binary directory (default: ~/.local/bin)"
                echo "  --help          Show this help"
                exit 0
                ;;
            *)
                error "Unknown option: $1"
                exit 1
                ;;
        esac
    done

    check_deps
    install_mroute
    configure_env
    print_usage
}

main "$@"
