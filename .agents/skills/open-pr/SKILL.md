---
name: open-pr
description: Open a pull request in pawtiful. Use when asked to open, create, or publish a pull request, or when implementation work is ready for review.
---

# Open a PR

## Branch

Branch from `main`, one concern per branch. Use `t3/<slug>` for agent work; otherwise `<type>/<slug>` (`fix/guest-invite-email`).

## Title

One line, imperative, no period:

```
type(scope): summary
```

Types: `feat`, `fix`, `refactor`, `docs`, `chore`, `build`, `test`, `polish`. Scope is `core`, `api`, `web`, `docs`, or `deps`; omit it when repo-wide.

`fix(web): compact the mobile signed-in masthead`

## Body

Short: why, then the smallest view that proves the change. Follow the `show-me` skill — a diff for shape, a call tree for flow, a file tree for layout, a table for before/after, Mermaid only when interaction is the point. Put prose next to its visual; cut headings that add nothing.

````markdown
## Change

A stale response can overwrite newer state. Guard the write.

```diff
 on(fetch)
-  set(state, response)
+  if response.id === current.id
+    set(state, response)
```

## Verification

- `pnpm lint`, `pnpm typecheck`, `pnpm build`: passed
- `pnpm test`: 57 passed, 3 opt-in skipped
````

Say what was skipped or not verified. Add `## Problem` or `## Coverage` (with sources) only when it earns its place.

## Before opening

- Run `pnpm lint`, `pnpm typecheck`, `pnpm build`, and relevant tests sequentially; run `git diff --check`.
- Stage only files for this change.
- Open ready for review against `main`. Squash merge: the PR title becomes the commit message.
