#!/usr/bin/env bash
# Deploy one app to Fly, then check it is healthy. Shared by scripts/deploy.sh and
# .github/workflows/deploy.yml so the two never drift. Usage: scripts/fly-deploy-app.sh api|web
# Auth comes from the saved flyctl login or FLY_API_TOKEN.
set -euo pipefail
cd "$(dirname "$0")/.."

app="$1"
case "$app" in
  api | web) ;;
  *) echo "usage: $0 api|web" >&2; exit 2 ;;
esac
name=$(sed -n 's/^app = "\(.*\)"/\1/p' "apps/$app/fly.toml")
url="https://$name.fly.dev"

# Context "." is the repo root so the build can see the workspace and lockfile.
# For the api, fly.toml's release_command runs migrations first; if they fail, the deploy aborts.
flyctl deploy . --config "apps/$app/fly.toml" --dockerfile "apps/$app/Dockerfile" --ha=false --remote-only

# Retries (about a minute) cover a machine waking from auto-stop and Inngest's
# 400 "another sync is already in progress" when someone else syncs at the same time.
retry=(--retry 10 --retry-all-errors --retry-delay 6)

# Tell Inngest Cloud about the new build's functions.
if [ "$app" = api ]; then
  curl -fsS "${retry[@]}" -X PUT "$url/api/inngest" && echo
fi

curl -fsS "${retry[@]}" "$url/api/health" && echo
