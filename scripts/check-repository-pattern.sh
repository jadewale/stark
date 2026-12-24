#!/usr/bin/env bash
# AGENTS.md rule: SQL lives only in *.repository.ts files. Fails if any other API file imports the
# database client or drizzle query helpers.
# Allowed: src/db/** (client + schema), src/migrate.ts, and src/auth/auth.ts (Better Auth's own adapter).
set -euo pipefail
cd "$(dirname "$0")/../apps/api/src"

violations=$(grep -rlE "from '(\.\./|\./)+db(/index)?'|from 'drizzle-orm" --include='*.ts' . \
  | grep -vE '\.repository\.ts$|^\./db/|^\./migrate\.ts$|^\./auth/auth\.ts$' || true)

if [ -n "$violations" ]; then
  echo "Database access outside a repository (see AGENTS.md):"
  echo "$violations" | sed 's/^\.\//  apps\/api\/src\//'
  exit 1
fi
echo "repository pattern: ok"
