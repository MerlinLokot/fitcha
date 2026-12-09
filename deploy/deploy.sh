#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${1:-}" != --current ]]; then
  git pull --ff-only
fi

compose=(docker compose --env-file .env.production -f compose.prod.yaml)
"${compose[@]}" build
"${compose[@]}" up -d --wait db
"${compose[@]}" run --rm --no-deps backend npm run db:migrate
"${compose[@]}" up -d
