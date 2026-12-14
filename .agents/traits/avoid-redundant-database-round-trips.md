---
name: avoid-redundant-database-round-trips
subject: Database operations that send multiple sequential statements.
requirement: Prefer returning rows from a write over reading them back. Combine
  related writes in a single typed statement when their inputs are already
  available and the result stays readable.
applicability: Keep separate statements when required for ordering, lock
  visibility, error handling or rollback guarantees.
purpose: Reduce database round trips without weakening domain guarantees.
---
