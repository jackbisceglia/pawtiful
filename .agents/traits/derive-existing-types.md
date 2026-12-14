---
name: derive-existing-types
subject: TypeScript types that appear to represent all or part of an existing
  domain model.
requirement: Check whether the type can be derived from the existing model,
  schema or table. Prefer inference, indexed access or Pick when the fields
  should stay in sync. If the available code does not establish a shared source,
  treat the match as inconclusive.
applicability: Respect module boundaries and keep independently evolving contracts separate.
purpose: Prevent duplicate field definitions from drifting without coupling
  unrelated types.
---
