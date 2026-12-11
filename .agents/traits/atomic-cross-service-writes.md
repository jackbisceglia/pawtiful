---
name: atomic-cross-service-writes
subject: Writes across services that must succeed or fail together.
requirement: >
  Keep all dependent writes in one transaction. Call the service that owns
  each write and make sure it participates in the caller's transaction.
purpose: Keep related changes atomic and let each service own its persistence operations.
---

When moving a Visit, the Visit service can call `Events.ensureImplicit` and
`Events.cleanupEmptyImplicit` inside its transaction. The shared Effect
Database carries the transaction through context.
