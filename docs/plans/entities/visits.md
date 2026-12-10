# Entity Spec: `Visit`

Implementation spec for `packages/core/src/modules/visits/`. Read [patterns.md](./patterns.md) first for shared conventions.

---

## Locked-In Decisions

1. **ID format:** `VisitId` uses UUIDv4 (`Id`).
2. **Guest cardinality & ownership:**
   - **1–10** unique active `Guest`s per `Visit` (`MAX_GUESTS_PER_VISIT = 10`, matching `MAX_ACTIVE_GUESTS_PER_USER = 10`).
   - Normalized join table `visit_guests (visit_id, guest_id, user_id)` with **composite FKs** `(visit_id, user_id) -> visits(id, user_id)` (`onDelete: "cascade"`) and `(guest_id, user_id) -> guests(id, user_id)` (`onDelete: "restrict"`), enforcing guest ownership at the PostgreSQL level.
   - Reverse index `visit_guests_guest_id_idx` supports fast lookup during `Guests.archive`.
3. **Uniqueness:** `uniqueIndex("visits_event_id_user_id_uidx").on(table.eventId, table.userId)` enforces at most **one `Visit` per `(eventId, userId)`** (`VisitAlreadyExists`).
4. **Current/past slot policy (`VisitAlreadyPassed`):**
   - Scheduling/joining/rescheduling allows the **currently active 15-minute slot** (`startsAt >= floor15m(now)`, e.g. checking in at 5:07 PM for 5:00 PM), rejecting earlier slots with `VisitAlreadyPassed`.
   - Editing (`updateGuests`, `reschedule`) or canceling (`cancel`) a visit whose `Event.startsAt < floor15m(now)` fails with `VisitAlreadyPassed`.
5. **Cancellation (`cancel`):** Hard delete on `visits` (cascades to `visit_guests`), followed by `Events.cleanupEmptyImplicit([eventId])` inside the same transaction. Hard deleting lets a user cleanly re-schedule the same slot without colliding with `visits_event_id_user_id_uidx`.
6. **Implicit `Event` delegation:** `Visits.schedule`, `Visits.reschedule`, and `Visits.cancel` call `Events.ensureImplicit` and `Events.cleanupEmptyImplicit` directly inside `db.transaction(...)` (participating automatically via `@effect/sql` Fiber context).
7. **Hydrated schedule read model (`EventWithVisits`):** Colocated in `visits/contract/schema.ts` (downstream of `events`, `users`, and `guests`—avoiding circular imports and extra files like `joined.ts`/`schedule.ts`). `Events.listByLocation` loads it in **1 single SQL query** via Drizzle relational `with`.
8. **Error naming & method naming:**
   - Uniform `<Entity><Condition>` errors: `VisitNotFound` (404, including wrong-owner access), `VisitAlreadyExists`, `VisitGuestsInvalid`, `VisitAlreadyPassed`.
   - Drop `ForUser` suffix: `Visits.listUpcoming(userId)`.

---

## Contract Files (`contract/`)

### `packages/core/src/modules/visits/contract/schema.ts`

```ts
import { Schema } from "effect";

import { hasMatchingDetailsTag } from "../../../lib/effect/index.js";
import { Id } from "../../../lib/id/service.js";
import { Event, EventId } from "../../events/contract/schema.js";
import { GuestId, PublicGuest } from "../../guests/contract/schema.js";
import { PublicUser, UserId } from "../../users/contract/schema.js";

export const MAX_GUESTS_PER_VISIT = 10;

export type VisitId = typeof VisitId.Type;
export const VisitId = Id.SchemaBranded("VisitId");

export type VisitGuestIds = typeof VisitGuestIds.Type;
export const VisitGuestIds = Schema.Array(GuestId).check(
  Schema.isMinLength(1),
  Schema.isMaxLength(MAX_GUESTS_PER_VISIT),
  Schema.makeFilter(
    (ids) => new Set(ids).size === ids.length || "Guest IDs must be unique",
  ),
);

export type Visit = typeof Visit.Type;
export const Visit = Schema.Struct({
  id: VisitId,
  eventId: EventId,
  userId: UserId,
  guestIds: VisitGuestIds,
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

/** Hydrated attendance entry nested inside EventWithVisits for public schedule views. */
export type VisitAttendee = typeof VisitAttendee.Type;
export const VisitAttendee = Schema.Struct({
  visitId: VisitId,
  user: PublicUser,
  guests: Schema.Array(PublicGuest),
  createdAt: Schema.DateTimeUtcFromString,
});

/** Hydrated park schedule entry returned by Events.listByLocation (single SQL query). */
export type EventWithVisits = typeof EventWithVisits.Type;
export const EventWithVisits = Schema.Struct({
  ...Event.fields,
  visits: Schema.Array(VisitAttendee),
}).check(hasMatchingDetailsTag);
```

### `packages/core/src/modules/visits/contract/errors.ts`

```ts
import { Schema } from "effect";

import { QuarterHourUtcFromString } from "../../../lib/schema.js";
import { EventId } from "../../events/contract/schema.js";
import { GuestId } from "../../guests/contract/schema.js";
import { UserId } from "../../users/contract/schema.js";
import { VisitId } from "./schema.js";

export class VisitNotFound extends Schema.TaggedError<VisitNotFound>()(
  "VisitNotFound",
  { visitId: VisitId },
) {}

export class VisitAlreadyExists extends Schema.TaggedError<VisitAlreadyExists>()(
  "VisitAlreadyExists",
  { eventId: EventId, userId: UserId },
) {}

export class VisitGuestsInvalid extends Schema.TaggedError<VisitGuestsInvalid>()(
  "VisitGuestsInvalid",
  { guestIds: Schema.Array(GuestId) },
) {}

export class VisitAlreadyPassed extends Schema.TaggedError<VisitAlreadyPassed>()(
  "VisitAlreadyPassed",
  { startsAt: QuarterHourUtcFromString },
) {}
```

### `packages/core/src/modules/visits/contract/service.ts`

```ts
import { Context, type Effect, type Schema } from "effect";

import type {
  DatabaseReadError,
  DatabaseTransactionError,
  DatabaseWriteError,
} from "../../../lib/database/errors.js";
import type { QuarterHourUtc } from "../../../lib/schema.js";
import type { EventNotFound } from "../../events/contract/errors.js";
import type { EventId } from "../../events/contract/schema.js";
import type { LocationNotFound } from "../../locations/contract/errors.js";
import type { LocationId } from "../../locations/contract/schema.js";
import type { UserId } from "../../users/contract/schema.js";
import type {
  VisitAlreadyExists,
  VisitAlreadyPassed,
  VisitGuestsInvalid,
  VisitNotFound,
} from "./errors.js";
import type { Visit, VisitGuestIds, VisitId } from "./schema.js";

export class Visits extends Context.Service<
  Visits,
  {
    readonly get: (
      userId: UserId,
      visitId: VisitId,
    ) => Effect.Effect<
      Visit,
      VisitNotFound | DatabaseReadError | Schema.SchemaError
    >;
    readonly listUpcoming: (
      userId: UserId,
    ) => Effect.Effect<
      readonly Visit[],
      DatabaseReadError | Schema.SchemaError
    >;
    /** Schedules a Visit at (locationId, startsAt), atomically finding/creating the implicit Event via Events.ensureImplicit. */
    readonly schedule: (
      userId: UserId,
      input: {
        readonly locationId: LocationId;
        readonly startsAt: QuarterHourUtc;
        readonly guestIds: VisitGuestIds;
      },
    ) => Effect.Effect<
      Visit,
      | LocationNotFound
      | VisitAlreadyExists
      | VisitGuestsInvalid
      | VisitAlreadyPassed
      | DatabaseTransactionError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
    /** "+1" on an existing Event (implicit or future explicit). */
    readonly joinEvent: (
      userId: UserId,
      input: {
        readonly eventId: EventId;
        readonly guestIds: VisitGuestIds;
      },
    ) => Effect.Effect<
      Visit,
      | EventNotFound
      | VisitAlreadyExists
      | VisitGuestsInvalid
      | VisitAlreadyPassed
      | DatabaseTransactionError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
    readonly updateGuests: (
      userId: UserId,
      visitId: VisitId,
      guestIds: VisitGuestIds,
    ) => Effect.Effect<
      Visit,
      | VisitNotFound
      | VisitGuestsInvalid
      | VisitAlreadyPassed
      | DatabaseTransactionError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
    /** Moves an existing Visit to another (locationId, startsAt) slot and calls Events.cleanupEmptyImplicit on the old Event. */
    readonly reschedule: (
      userId: UserId,
      visitId: VisitId,
      input: {
        readonly locationId: LocationId;
        readonly startsAt: QuarterHourUtc;
      },
    ) => Effect.Effect<
      Visit,
      | VisitNotFound
      | LocationNotFound
      | VisitAlreadyExists
      | VisitAlreadyPassed
      | DatabaseTransactionError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
    /** Hard-deletes the Visit (cascades to visit_guests) and calls Events.cleanupEmptyImplicit on its Event. */
    readonly cancel: (
      userId: UserId,
      visitId: VisitId,
    ) => Effect.Effect<
      void,
      | VisitNotFound
      | VisitAlreadyPassed
      | DatabaseTransactionError
      | DatabaseWriteError
    >;
  }
>()("@pawtiful/core/Visits") {}
```

### `packages/core/src/modules/visits/contract/sql.ts` (Pure DDL)

```ts
import {
  foreignKey,
  index,
  primaryKey,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import {
  postgresTable,
  timestamps,
} from "../../../lib/database/drizzle/index.js";
import { eventsTable } from "../../events/contract/sql.js";
import { guestsTable } from "../../guests/contract/sql.js";
import { usersTable } from "../../users/contract/sql.js";

export const visitsTable = postgresTable(
  "visits",
  {
    id: text().primaryKey(),
    eventId: text()
      .notNull()
      .references(() => eventsTable.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [
    // At most one Visit per (eventId, userId)
    uniqueIndex("visits_event_id_user_id_uidx").on(table.eventId, table.userId),
    index("visits_user_id_idx").on(table.userId),
    // Supports composite FK ownership enforcement from visit_guests
    uniqueIndex("visits_id_user_id_uidx").on(table.id, table.userId),
  ],
);

export const visitGuestsTable = postgresTable(
  "visit_guests",
  {
    visitId: text().notNull(),
    guestId: text().notNull(),
    userId: text().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.visitId, table.guestId] }),
    index("visit_guests_guest_id_idx").on(table.guestId),
    foreignKey({
      name: "visit_guests_visit_owner_fk",
      columns: [table.visitId, table.userId],
      foreignColumns: [visitsTable.id, visitsTable.userId],
    }).onDelete("cascade"),
    foreignKey({
      name: "visit_guests_guest_owner_fk",
      columns: [table.guestId, table.userId],
      foreignColumns: [guestsTable.id, guestsTable.userId],
    }).onDelete("restrict"),
  ],
);
```

---

## Implementation Notes (`impl/`)

- **`impl/row.ts`**: `fromRow(visitRow, guestRows)` assembles `guestIds` and decodes via `Schema.decodeEffect(Visit)`.
- **`impl/layer.ts`**:
  - Helper `floorToQuarterHourUtc(now)` computes the start of the current 15-minute slot (`Math.floor(millis / 900_000) * 900_000`) for `VisitAlreadyPassed` checks.
  - Helper `assertActiveOwnedGuests(userId, guestIds)` verifies every ID exists in `guestsTable` with `userId` and `archivedAt IS NULL`, failing with `VisitGuestsInvalid` (carrying the offending IDs) otherwise.
  - `schedule`: inside `db.transaction`, checks `startsAt >= floor15m(now)`, validates active owned guests, calls `Events.ensureImplicit(locationId, startsAt)`, inserts `visits` (mapping `visits_event_id_user_id_uidx` unique violation → `VisitAlreadyExists`) + `visit_guests`.
  - `joinEvent`: inside `db.transaction`, locks target `events` row `FOR SHARE` (`EventNotFound`), checks `startsAt >= floor15m(now)`, validates guests, inserts `visits` + `visit_guests`.
  - `updateGuests`: inside `db.transaction`, locks visit + checks ownership (`VisitNotFound`) & `event.startsAt >= floor15m(now)` (`VisitAlreadyPassed`), validates new `guestIds`, replaces `visit_guests` rows.
  - `reschedule`: inside `db.transaction`, locks visit + checks ownership & not passed, checks target `startsAt >= floor15m(now)`, calls `Events.ensureImplicit(target.locationId, target.startsAt)`, updates `visits.eventId` (mapping unique violation → `VisitAlreadyExists`), and calls `Events.cleanupEmptyImplicit([oldEventId])`.
  - `cancel`: inside `db.transaction`, locks visit + checks ownership & not passed, deletes `visits` row (cascades to `visit_guests`), and calls `Events.cleanupEmptyImplicit([eventId])`.

---

## Drizzle Relations Contribution (`lib/database/definitions/relations.ts`)

```ts
visitsTable: {
  event: d.one.eventsTable({ from: d.visitsTable.eventId, to: d.eventsTable.id }),
  user: d.one.usersTable({ from: d.visitsTable.userId, to: d.usersTable.id }),
  guests: d.many.guestsTable({
    from: d.visitsTable.id.through(d.visitGuestsTable.visitId),
    to: d.guestsTable.id.through(d.visitGuestsTable.guestId),
  }),
},
visitGuestsTable: {
  visit: d.one.visitsTable({ from: d.visitGuestsTable.visitId, to: d.visitsTable.id }),
  guest: d.one.guestsTable({ from: d.visitGuestsTable.guestId, to: d.guestsTable.id }),
},
```
