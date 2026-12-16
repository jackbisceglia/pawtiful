---
name: direct-use-of-existing-operations
subject: Helpers, factories and lookup objects introduced around an existing operation.
requirement: Prefer calling an existing operation directly when it expresses the
  same behavior. Flag a wrapper that merely renames or partially applies a call,
  rebuilds a library check with the same semantics, or mirrors existing values
  without owning a separate policy. Allow helpers that enforce an invariant,
  coordinate multiple operations, manage a dependency lifetime, preserve
  inference or isolate a real compatibility boundary.
purpose: Keep the behavior and dependencies visible where a change is made.
---
A factory capturing one service just to forward it to a request helper adds little. A helper that verifies a session and decodes its identifier earns its place. A native nonempty-object check can replace a hand-written key count only if missing, unknown and undefined fields behave as required.