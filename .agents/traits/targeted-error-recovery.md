---
name: targeted-error-recovery
subject: Effect code that handles specific tagged errors.
requirement: Prefer Effect.catchTag or Effect.catchTags when selecting errors by
  tag. Use another approach when it fits the operation better, such as
  Effect.mapError for a uniform transformation or Effect.catchIf for a condition
  within one tag. Preserve unrelated failures.
purpose: Make selective error handling easy to read while allowing the simplest
  suitable Effect operator.
---
