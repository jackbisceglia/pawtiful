#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1
  pwd
)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"

cd "$REPO_ROOT"

# In a linked git worktree, copy .env from the primary checkout if missing.
git_dir="$(git rev-parse --path-format=absolute --git-dir 2>/dev/null || true)"
git_common_dir="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)"
if [ -n "$git_dir" ] && [ -n "$git_common_dir" ] && [ "$git_dir" != "$git_common_dir" ] && [ ! -f "$REPO_ROOT/.env" ]; then
  main_root="$(dirname "$git_common_dir")"
  if [ -f "$main_root/.env" ]; then
    cp "$main_root/.env" "$REPO_ROOT/.env"
  fi
fi

pnpm install
pnpm build
