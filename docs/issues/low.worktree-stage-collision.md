# Worktree stage name collision

## Problem

Linked Git worktrees derive their Alchemy stage from `path.basename(topLevel)` normalized to `[a-z0-9_-]`. Two distinct linked worktrees can resolve to the same stage name (e.g. `dev_<user>_<name>`) and share or destroy each other's Alchemy state if:

1. They share the same leaf directory name under different parent directories (e.g. `../a/scaffold` and `../b/scaffold`).
2. Their directory names differ only in punctuation that normalizes to `-` (e.g. `fix.auth` and `fix-auth`).

Low likelihood when worktrees are managed under a single parent directory with unique generated names.

## Where

- `scripts/get-stage.ts` (`Worktree`)

## Fix

Derive uniqueness from Git's worktree identifier (`path.basename(git)` under `.git/worktrees/<id>`) or append a short stable hash of the resolved worktree path/ID after normalization.
