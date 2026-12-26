#!/usr/bin/env bash
set -euo pipefail

# Checks each document generates without a warning and each committed client matches it.
# `--write` regenerates packages/api's client instead.

FRONTEND={{ cookiecutter.project_slug }}-frontend
GENERATE=$FRONTEND/node_modules/.bin/openapi-typescript
GENERATED=$FRONTEND/packages/api/src/schema.ts

backend() {
  # Same exec-or-run split as migration_check.sh; a document reads no table, so no database is needed.
  if [ -n "$(docker compose ps --status running --quiet backend 2>/dev/null)" ]; then
    docker compose exec -T backend "$@"
  else
    docker compose run --rm --no-deps -T backend "$@"
  fi
}

if [ ! -x "$GENERATE" ]; then
  echo "openapi-check: $GENERATE is missing - run npm ci in $FRONTEND first." >&2
  exit 1
fi

SCRATCH=$(mktemp -d)
trap 'rm -rf "$SCRATCH"' EXIT

backend python manage.py openapi_document api > "$SCRATCH/api.json"
{%- if cookiecutter.social_login != "excluded" %}
# Provider-only sign-in turns passkey login off; the client serves a project either way, so it is checked with it on.
backend env {{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY=false python manage.py openapi_document auth > "$SCRATCH/auth.json"
{%- else %}
backend python manage.py openapi_document auth > "$SCRATCH/auth.json"
{%- endif %}
"$GENERATE" "$SCRATCH/api.json" --output "$SCRATCH/api.ts" > /dev/null

if [ "${1:-}" = "--write" ]; then
  cp "$SCRATCH/api.ts" "$GENERATED"
  echo "openapi-check: regenerated $GENERATED."
fi

failed=0
if ! diff -q "$GENERATED" "$SCRATCH/api.ts" > /dev/null; then
  echo "openapi-check: $GENERATED is not what this API produces." >&2
  # `|| true`: otherwise pipefail ends the run before the auth client is checked.
  { diff "$GENERATED" "$SCRATCH/api.ts" || true; } | head -20 >&2
  echo "               Regenerate it with scripts/pre-commit/openapi_check.sh --write and commit the result." >&2
  failed=1
fi

# packages/api's list of the acts that need a fresh proof, against what the backend gates.
node "$FRONTEND/packages/api/check-gated.mjs" "$SCRATCH/api.json" || failed=1
{%- if cookiecutter.offline != "excluded" %}

# The tables a device may keep, as the backend declares them.
node "$FRONTEND/packages/api/check-sync.mjs" "$SCRATCH/api.json" "$@" || failed=1
{%- endif %}

# packages/auth-api is hand-written: its operations are checked against what allauth serves.
node "$FRONTEND/packages/auth-api/check-schema-paths.mjs" "$SCRATCH/auth.json" || failed=1

exit "$failed"
