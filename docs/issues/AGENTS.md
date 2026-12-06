# Issues

Lightweight, repo-tracked issue list for known bugs, edge cases, and deferred polish.

## Naming

Use `<severity>.<short-slug>.md`:

- **Severity**: `critical`, `high`, `medium`, or `low` (groups issues by priority in directory listings).
- **Slug**: short, lowercase, kebab-case semantic summary (e.g., `low.worktree-stage-collision.md`).

## Format & lifecycle

Keep each issue brief:

1. **Problem** — what can break and when it triggers.
2. **Where** — exact file path(s).
3. **Fix** — concise direction for resolving it.

Delete the issue file in the PR that resolves it.
