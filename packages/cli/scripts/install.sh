#!/bin/bash
# mRoute CLI Installation Script
# Supports: Linux, macOS, Windows (via Git Bash/WSL)

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
PACKAGE_NAME="@mroute/cli"
INSTALL_DIR="${INSTALL_DIR:-$HOME/.mroute}"
BIN_DIR="${BIN_DIR:-$HOME/.local/bin}"
NODE_MIN_VERSION=18

# Logging functions
log_info() {
  echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
  echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
  echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
  echo -e "${RED}[ERROR]${NC} $1"
}

# Check if command exists
command_exists() {
  command -v "$1" >/dev/null 2>&1
}

# Check Node.js version
check_node() {
  if ! command_exists node; then
    log_error "Node.js is not installed"
    log_info "Please install Node.js ${NODE_MIN_VERSION} or later: https://nodejs.org/"
    exit 1
  fi

  local node_version
  node_version=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)

  if [ "$node_version" -lt "$NODE_MIN_VERSION" ]; then
    log_error "Node.js version ${NODE_MIN_VERSION} or later is required (found: $(node --version))"
    exit 1
  fi

  log_success "Node.js $(node --version) detected"
}

# Check npm
check_npm() {
  if ! command_exists npm; then
    log_error "npm is not installed"
    exit 1
  fi

  log_success "npm $(npm --version) detected"
}

# Detect package manager
detect_package_manager() {
  if command_exists pnpm; then
    echo "pnpm"
  elif command_exists yarn; then
    echo "yarn"
  else
    echo "npm"
  fi
}

# Install CLI
install_cli() {
  local pm=$1
  local version=${2:-latest}

  log_info "Installing ${PACKAGE_NAME}@${version} using ${pm}..."

  case $pm in
    npm)
      npm install -g "${PACKAGE_NAME}@${version}"
      ;;
    yarn)
      yarn global add "${PACKAGE_NAME}@${version}"
      ;;
    pnpm)
      pnpm add -g "${PACKAGE_NAME}@${version}"
      ;;
  esac

  log_success "${PACKAGE_NAME} installed successfully"
}

# Create bin directory if needed
setup_bin_dir() {
  if [ ! -d "$BIN_DIR" ]; then
    log_info "Creating bin directory: $BIN_DIR"
    mkdir -p "$BIN_DIR"
  fi

  # Check if bin dir is in PATH
  case ":$PATH:" in
    *":$BIN_DIR:"*)
      # In PATH
      ;;
    *)
      log_warning "$BIN_DIR is not in your PATH"
      log_info "Add the following to your shell profile:"
      echo "  export PATH=\"\$PATH:$BIN_DIR\""
      ;;
  esac
}

# Verify installation
verify_installation() {
  log_info "Verifying installation..."

  if command_exists mroute; then
    local version
    version=$(mroute --version 2>/dev/null || echo "unknown")
    log_success "mRoute CLI installed: $version"

    # Test command
    if mroute status >/dev/null 2>&1; then
      log_success "CLI is working correctly"
    else
      log_warning "CLI may need initialization (run: mroute init --wizard)"
    fi
  else
    log_error "Installation verification failed"
    log_info "Please check that your PATH includes the npm global bin directory"
    exit 1
  fi
}

# Post-install setup
post_install() {
  log_info "Setting up mRoute..."

  # Create config directory
  mkdir -p "$HOME/.mroute"

  # Check for API keys
  if [ -z "$ANTHROPIC_API_KEY" ] && [ -z "$OPENAI_API_KEY" ]; then
    log_warning "No API keys configured"
    log_info "Set ANTHROPIC_API_KEY or OPENAI_API_KEY in your environment"
    log_info "Or run: mroute config set-apikey <provider>"
  fi

  log_success "Setup complete!"
}

# Print next steps
print_next_steps() {
  echo ""
  echo "==================================="
  log_success "mRoute CLI installed successfully!"
  echo "==================================="
  echo ""
  echo "Quick start:"
  echo "  1. Run ${YELLOW}mroute init --wizard${NC} to configure your project"
  echo "  2. Run ${YELLOW}mroute doctor${NC} to verify setup"
  echo "  3. Run ${YELLOW}mroute hooks intelligence --status${NC} to check AI features"
  echo ""
  echo "Useful commands:"
  echo "  ${YELLOW}mroute --help${NC}          Show all commands"
  echo "  ${YELLOW}mroute init --wizard${NC}   Interactive setup"
  echo "  ${YELLOW}mroute workflow list${NC}     List workflows"
  echo "  ${YELLOW}mroute status${NC}            Check system status"
  echo ""
  echo "For more information:"
  echo "  ${BLUE}https://github.com/mroute/cli${NC}"
  echo ""
}

# Main installation
main() {
  echo "==================================="
  echo "  mRoute CLI Installer"
  echo "==================================="
  echo ""

  local version="${1:-latest}"
  local pm

  # Pre-flight checks
  check_node
  check_npm

  # Setup
  setup_bin_dir

  # Detect package manager
  pm=$(detect_package_manager)
  log_info "Using package manager: $pm"

  # Install
  install_cli "$pm" "$version"

  # Verify
  verify_installation

  # Post-install
  post_install

  # Print next steps
  print_next_steps
}

# Run main
main "$@"
