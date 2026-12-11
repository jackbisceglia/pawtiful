---
name: database-operation-errors
subject: Drizzle failures leaving a persistence operation.
requirement: >
  Map database failures through the matching shared read, write, delete, or
  transaction error helper where available. Include a stable operation name,
  preserve the cause, and keep metadata free of secrets and personal data.
purpose: Let callers distinguish database failures and trace them back to the failing operation.
---

For a Visit read, use an operation label such as `Visits.get`. The
[database error module](../../packages/core/src/lib/database/errors.ts) contains
the shared types and mapping helpers.
