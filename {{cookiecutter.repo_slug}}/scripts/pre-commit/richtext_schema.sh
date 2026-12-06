#!/usr/bin/env bash
# Rewrites the backend's rich text schema from the editor's extensions; fails, once, when that changed it.
set -euo pipefail

cd {{ cookiecutter.project_slug }}-frontend/apps/web
before=$(cat ../../../{{ cookiecutter.project_slug }}/richtext/tiptap-schema.json 2>/dev/null || true)
npm run --silent richtext:schema
if [ "$before" != "$(cat ../../../{{ cookiecutter.project_slug }}/richtext/tiptap-schema.json)" ]; then
  echo "{{ cookiecutter.project_slug }}/richtext/tiptap-schema.json updated; stage it, commit again."
  exit 1
fi
