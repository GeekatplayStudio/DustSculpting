#!/bin/bash

cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if ! command -v node >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then
  # Finder-launched Terminal windows do not always load nvm automatically.
  . "$HOME/.nvm/nvm.sh"
fi

if ! command -v node >/dev/null 2>&1; then
  echo
  echo "DustForge needs Node.js 22.13 or newer."
  echo "Download the current LTS version from:"
  echo "https://nodejs.org/"
  echo
  read -r -n 1 -p "Press any key to close..."
  echo
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo
  echo "npm was not found. Reinstall Node.js from https://nodejs.org/"
  echo
  read -r -n 1 -p "Press any key to close..."
  echo
  exit 1
fi

node "scripts/start-local.mjs"
status=$?

if [ "$status" -ne 0 ]; then
  echo
  read -r -n 1 -p "DustForge stopped because of an error. Press any key to close..."
  echo
fi

exit "$status"
