#!/bin/bash
# mRoute CLI Uninstallation Script

set -e

PACKAGE_NAME="@mroute/cli"

echo "Uninstalling ${PACKAGE_NAME}..."

# Detect package manager
if command -v pnpm >/dev/null 2>&1; then
  pnpm remove -g "$PACKAGE_NAME" 2>/dev/null || true
elif command -v yarn >/dev/null 2>&1; then
  yarn global remove "$PACKAGE_NAME" 2>/dev/null || true
fi

# Always try npm
npm uninstall -g "$PACKAGE_NAME" 2>/dev/null || true

# Remove config directory (optional)
if [ -d "$HOME/.mroute" ]; then
  read -p "Remove configuration directory ($HOME/.mroute)? [y/N] " -n 1 -r
  echo
  if [[ $REPLY =~ ^[Yy]$ ]]; then
    rm -rf "$HOME/.mroute"
    echo "Configuration removed"
  fi
fi

echo "mRoute CLI uninstalled successfully"
