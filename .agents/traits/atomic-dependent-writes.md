---
name: atomic-dependent-writes
subject: Dependent database writes that must succeed or fail together, including
  writes across services.
requirement: Keep all dependent writes in one shared transaction, ensuring that
  any called services performing those writes participate in the caller's
  transaction.
applicability: A single CRUD statement needs no explicit transaction.
purpose: Prevent failures from leaving related changes partially applied.
---
Replacing a collection by deleting its entries and inserting new ones must roll back the deletion if insertion fails.

When moving a Visit, the Visit service can call `Events.getOrCreateImplicit` and `Events.cleanupEmptyImplicit` inside its transaction. The shared Effect Database carries the transaction through context.