#!/usr/bin/env bash
# One-time setup of an Ubuntu (22.04/24.04) machine for Lola Speak development:
# Node.js 22, pnpm, Python and the system libraries Electron needs.
#   --with-api   also MongoDB and the C++ chat engine, for the API (apps/api), which the apps do not use
set -euo pipefail

with_api=false
if [ "${1:-}" = "--with-api" ]; then with_api=true; fi

NODE_MAJOR="${NODE_MAJOR:-22}"
PNPM_VERSION="${PNPM_VERSION:-12.4.2}"
MONGODB_VERSION="${MONGODB_VERSION:-8.0}"

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
codename="$(. /etc/os-release && echo "$VERSION_CODENAME")"

sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg

# "python" runs the scripts in tools/.
sudo apt-get install -y python-is-python3

if $with_api; then
  # C++ toolchain for the conversation engine (packages/lola-engine).
  sudo apt-get install -y build-essential cmake ninja-build
fi

# Electron runtime libraries (GTK, NSS, audio, GPU buffer management, X11/Wayland).
sudo apt-get install -y libgtk-3-0 libnss3 libgbm1 libxss1 libxtst6 libnotify4 \
  libsecret-1-0 libdrm2 libxkbfile1 xdg-utils fonts-noto-color-emoji
sudo apt-get install -y libasound2t64 2>/dev/null || sudo apt-get install -y libasound2

# Node.js
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt "$NODE_MAJOR" ]; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | sudo -E bash -
  sudo apt-get install -y nodejs
fi

# pnpm (through corepack, pinned to the version in package.json)
sudo corepack enable
corepack prepare "pnpm@${PNPM_VERSION}" --activate

# MongoDB Community
if $with_api && ! command -v mongod >/dev/null; then
  curl -fsSL "https://www.mongodb.org/static/pgp/server-${MONGODB_VERSION}.asc" |
    sudo gpg --dearmor --yes -o "/usr/share/keyrings/mongodb-server-${MONGODB_VERSION}.gpg"
  echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-${MONGODB_VERSION}.gpg ] https://repo.mongodb.org/apt/ubuntu ${codename}/mongodb-org/${MONGODB_VERSION} multiverse" |
    sudo tee "/etc/apt/sources.list.d/mongodb-org-${MONGODB_VERSION}.list" >/dev/null
  sudo apt-get update
  sudo apt-get install -y mongodb-org
fi

cd "$project_root"
pnpm install --frozen-lockfile

if $with_api; then
  [ -f .env ] || cp .env.example .env
  # Builds the AI chat engine and downloads ONNX Runtime for Linux.
  pnpm build:engine
fi

echo
echo "Setup complete. The app also needs its content pack (content-dist): copy it from another PC, or make it with"
echo "  LOLA_ANDROID=/path/to/LolaSpeak pnpm content"
echo "Then start with: ./scripts/start-local.sh"
