---
name: shared-defaults-ownership
subject: Configuration shared by a small number of components.
requirement: Keep component-specific settings in their own declarations. Prefer
  repeating a few straightforward settings when extracting them would hide the
  configuration behind a helper. Share logic that enforces a common policy or
  invariant. Avoid a defaults module that enumerates its consumers or selects
  behavior by their names.
purpose: Make each component’s settings easy to read in place while keeping
  shared policy consistent.
---
API and Web can each declare compatibility settings and development ports inline. Each chooses its own base domain and calls stagedDomain to apply the same deployment policy.