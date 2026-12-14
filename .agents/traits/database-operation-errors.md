---
name: database-operation-errors
subject: Persistence failures translated for callers.
requirement: >
  Preserve the original cause and identify the failed operation when wrapping
  a database failure. Include only diagnostic context that is safe to log.
purpose: Let callers trace a failure back to the operation that produced it.
---

For a Visit read, use an operation label such as `Visits.get`. The
[database error module](../../packages/core/src/lib/database/errors.ts) contains
the shared types and mapping helpers.
