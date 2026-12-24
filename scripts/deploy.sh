#!/usr/bin/env bash
# Deploy both apps to Fly from the repo root. Usage: ./scripts/deploy.sh [api|web]
# Merges to main deploy automatically (.github/workflows/deploy.yml); this is for manual deploys.
set -euo pipefail
cd "$(dirname "$0")/.."

fly auth whoami >/dev/null

deploy() {
  local app="$1" name
  name=$(sed -n 's/^app = "\(.*\)"/\1/p' "apps/$app/fly.toml")
  fly apps list --json | grep -q "\"Name\": *\"$name\"" || fly apps create "$name" --org personal
  # API secrets come from the gitignored apps/api/.env.production; --stage applies them with this deploy.
  if [ "$app" = api ] && [ -f apps/api/.env.production ]; then
    grep -vE '^\s*(#|$)' apps/api/.env.production | fly secrets import --stage -a "$name"
  fi
  ./scripts/fly-deploy-app.sh "$app"
}

for app in "${@:-api web}"; do
  for a in $app; do deploy "$a"; done
done
