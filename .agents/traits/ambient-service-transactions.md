---
name: ambient-service-transactions
subject: Core persistence operations spanning services that share the Effect Drizzle Database.
requirement: >
  Wrap the operation in db.transaction and call sibling services through their
  contracts from inside the transaction. Let the shared Database carry the
  active transaction through Effect context.
purpose: Keep related changes atomic and let each service own its persistence operations.
---

When moving a Visit, call `Events.ensureImplicit` and
`Events.cleanupEmptyImplicit` from the Visit transaction.
