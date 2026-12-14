# Visit/Guest atomicity

## Problem

Follow-up to [PR #10](https://github.com/jackbisceglia/pawtiful/pull/10). A future Visit must have at least one active Guest owned by its User. Removing the last Visit must also remove its implicit Event.

**Reproduced on PGlite**

- At 17:07, archive the only Guest on a 17:00 Visit. Archival correctly preserves the current slot, but rescheduling that Visit to tomorrow carries the archived Guest forward.

**Concurrency risks to reproduce on independent PostgreSQL connections**

- Archive both Guests on the same future Visit concurrently. Each transaction can see the other's Guest and leave the Visit empty. Subsequent reads fail to decode it.
- Schedule a Visit while the last attendee cancels. Cleanup can delete the implicit Event after an insert conflict but before the locking read. The scheduling operation then dies.
- Move two Users' Visits between the same two slots in opposite directions. Each transaction can hold a shared lock on its destination while waiting for an exclusive lock on its source. Cleanup of overlapping sets of Events can also acquire locks in different orders.

## Where

- `packages/core/src/modules/guests/impl/layer.ts` — `archive`
- `packages/core/src/modules/visits/impl/layer.ts` — `removeGuestFromFuture`, `reschedule`, `updateGuests`, `joinEvent`, `cancel`
- `packages/core/src/modules/events/impl/layer.ts` — `getOrCreateImplicit`, `cleanupEmptyImplicit`

## Fix

- [ ] Revalidate Guest ownership and active status inside rescheduling. Failed moves must preserve the original Visit and leave no new empty Event.
- [ ] Serialize Guest removal per affected Visit. Cancel emptied Visits and clean up implicit Events atomically, preserving shared Events and historical attendance.
- [ ] Handle a disappearing implicit Event by retrying the slot lookup or creation. Joining a specific deleted Event should return `EventNotFound`.
- [ ] Acquire locks in a consistent order across operations, including both source and destination Events. Test opposite moves and overlapping cleanup.
- [ ] Add deterministic regression tests for each case. Use separate PostgreSQL connections for races. The single-connection PGlite suite covers rollback and slot boundaries but cannot verify concurrent transactions.

Related Visit fixes from the same review: check Visit ownership and editability before reporting invalid Guests in `updateGuests` without reversing lock order. Decode stored Event IDs through the typed error channel instead of calling `EventId.make` on unchecked rows.
