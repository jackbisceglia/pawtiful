# Entity & Schema Plans (`@pawtiful/core`)

Locked-in entity specifications ready for parallel per-module implementation threads. Give every implementation thread [patterns.md](./patterns.md) plus its entity spec below.

## Index

| File | Scope |
| --- | --- |
| [patterns.md](./patterns.md) | Shared architecture & conventions (`contract/` + `impl/`, `Type`-before-`Data`, `impl/row.ts`, ID strategy, `PhotoUrl`, `QuarterHourUtc`, error naming, lint rules, ambient transactions) |
| [users-and-auth.md](./users-and-auth.md) | `modules/users/` (`User`, `PublicUser`, `Users` service, `usersTable`) + `modules/auth/` (Better Auth tables for Password signup + Password/Email OTP login) |
| [guests.md](./guests.md) | `modules/guests/` (`Guest`, `PublicGuest`, `Guests` service, `guestsTable`, soft-delete pruning, 10-guest cap) |
| [locations.md](./locations.md) | `modules/locations/` (`Location`, 12-char `DisplayId`, flat address columns, `timezone`, `Locations` service, `locationsTable`) |
| [events.md](./events.md) | `modules/events/` (`Event`, `EventDetails` discriminated union, `variants/implicit.ts`, `Events` service including `ensureImplicit` / `cleanupEmptyImplicit`, `eventsTable`) |
| [visits.md](./visits.md) | `modules/visits/` (`Visit`, `VisitAttendee`, `EventWithVisits`, `Visits` service, `visitsTable` + `visitGuestsTable` with composite ownership FKs) |

## Related Decisions & Follow-ups

- [ADR 0003 — Organize Core Modules into `contract/` and `impl/`](../../adr/0003-module-contract-impl-layout.md)
- Before merging the final entity-module PR, consolidate this index, the shared patterns, and the five entity specs into `docs/plans/entity-plan.md`. Preserve useful decisions and links, update references to the old files, and keep ADR 0003 separate.
- **Follow-up doc/lib tweaks when implementing:**
  - Update `DISPLAY_ID_LENGTH` from `21` → `12` in `packages/core/src/lib/display-id/service.ts` (+ `id.test.ts`).
  - Update `docs/plan.md` §3–4 to reflect Password signup + Password/Email OTP login, UUIDv4 (`Id`) vs 12-char `DisplayId` on `Location`, and flat address + `timezone` on `Location`.
  - Add custom `oxlint` `jsPlugins` rules (`type-before-value`, `module-structure`, and contract import boundaries).
