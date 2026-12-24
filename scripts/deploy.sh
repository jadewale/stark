#!/usr/bin/env bash
# Deploy both apps to Fly from the repo root. Usage: ./scripts/deploy.sh [api|web]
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
  # Context "." is the repo root so the build can see the workspace and lockfile.
  fly deploy . --config "apps/$app/fly.toml" --dockerfile "apps/$app/Dockerfile" --ha=false
  # Tell Inngest Cloud about the new build's functions.
  if [ "$app" = api ]; then curl -fsS -X PUT https://stark-test-api.fly.dev/api/inngest && echo; fi
}

for app in "${@:-api web}"; do
  for a in $app; do deploy "$a"; done
done

curl -fsS https://stark-test-api.fly.dev/api/health && echo
curl -fsS https://stark-test-web.fly.dev/api/health && echo
