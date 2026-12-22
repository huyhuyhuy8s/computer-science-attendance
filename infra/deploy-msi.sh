#!/usr/bin/env bash
# Copy this working tree to the MSI, build it there and publish it with Tailscale Funnel.
#   bash infra/deploy-msi.sh [ssh host]        # default: msi-ts
# Needs Docker with Compose on the MSI. Safe to re-run: keeps the MSI's .env and all data.
set -euo pipefail
cd "$(dirname "$0")/.."

host=${1:-msi-ts}
dir=Projects/computer-science-attendance

# Ignored files (.env, node_modules, photos) are neither copied nor deleted there.
rsync -a --delete --exclude=.git --filter=':- .gitignore' ./ "$host:$dir/"

ssh "$host" bash -s -- "$dir" <<'REMOTE'
set -euo pipefail
cd "$HOME/$1"

name=$(tailscale status --json | grep -m1 '"DNSName"' | cut -d'"' -f4)
url="https://${name%.}"

if [ ! -f .env ]; then
  umask 077
  cat >.env <<EOF
APP_URL=$url
POSTGRES_PASSWORD=$(openssl rand -hex 24)
AUTH_SECRET=$(openssl rand -hex 32)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
ADMIN_EMAIL=
EOF
  echo "Created .env with new secrets."
fi

docker compose build
docker compose up -d --wait --wait-timeout 900 --remove-orphans

port=$(grep -E '^WEB_PORT=' .env | cut -d= -f2 || true)
tailscale funnel --bg "${port:-3000}"
echo "Running at $url"
grep -qE '^GOOGLE_CLIENT_ID=.+' .env || echo "Sign-in is off: fill in the GOOGLE_* values and ADMIN_EMAIL in $PWD/.env, then run this again."
REMOTE
