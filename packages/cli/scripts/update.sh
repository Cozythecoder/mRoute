#!/bin/bash
# mRoute CLI Update Script

set -e

PACKAGE_NAME="@mroute/cli"
VERSION="${1:-latest}"

echo "Updating ${PACKAGE_NAME} to ${VERSION}..."

# Detect package manager and update
if command -v pnpm >/dev/null 2>&1; then
  pnpm update -g "${PACKAGE_NAME}@${VERSION}"
elif command -v yarn >/dev/null 2>&1; then
  yarn global upgrade "${PACKAGE_NAME}@${VERSION}"
else
  npm update -g "${PACKAGE_NAME}@${VERSION}"
fi

echo "Update complete!"
mroute --version
