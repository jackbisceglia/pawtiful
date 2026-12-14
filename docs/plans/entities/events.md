# Entity Spec: `Event`

Implementation spec for `packages/core/src/modules/events/`. Read [patterns.md](./patterns.md) and [ADR 0002](../../adr/0002-discriminated-union-events.md) first for shared conventions.

---

## Locked-In Decisions

1. **ID format:** `EventId` uses UUIDv4 (`Id`).
2. **Discriminated union (`_tag` + `details: jsonb`):**
   - Variant schemas live under `contract/variants/` (starting with `contract/variants/implicit.ts`; future hosted events add `contract/variants/explicit.ts`).
   - `EventDetails = TaggedUnion([ImplicitEventDetails])` keeps `EventDetails.tags` synced automatically between Drizzle's `_tag` enum column and Effect's `EventTag`.
   - Enforced at both Effect Schema (`hasMatchingDetailsTag`) and Postgres (`CHECK (_tag = details->>'_tag')`).
3. **15-minute `startsAt` snapping & `timestamptz`:**
   - Stored as PostgreSQL `timestamp({ withTimezone: true, mode: "date" })` for native range scans and a DB-level `CHECK` constraint enforcing `:00`, `:15`, `:30`, `:45` with zero seconds/subseconds in UTC.
   - Domain `Event.startsAt` uses `QuarterHourUtcFromString` (JSON ISO-8601 string), bridged by `impl/row.ts`.
4. **Partial unique index for implicit events:**
   - `uniqueIndex("events_implicit_location_starts_at_uidx").on(table.locationId, table.startsAt).where(sql\`${table._tag} = 'implicit'\`)` guarantees at most one implicit `Event` per `(locationId, startsAt)` while allowing multiple future explicit hosted `Event`s at the same slot.
5. **Server-managed implicit `Event` lifecycle via `Events` service:**
   - Because `drizzle-orm/effect-postgres` wraps `@effect/sql`'s `client.withTransaction(...)` (propagating active transactions via Effect Fiber context), `Visits`, `Guests.archive`, and `Users.archive` call `Events.ensureImplicit(...)` and `Events.cleanupEmptyImplicit(...)` directly inside their transactions—keeping all `eventsTable` SQL in `modules/events/`.
   - No `joined.ts` file: `EventWithVisits` lives in `modules/visits/contract/schema.ts` (avoiding circular imports since `visits` already depends on `events`, `users`, and `guests`).

---

## Contract Files (`contract/`)

### `packages/core/src/modules/events/contract/variants/implicit.ts`

```ts
import { Schema } from "effect";

export type ImplicitEventDetails = typeof ImplicitEventDetails.Type;
export const ImplicitEventDetails = Schema.TaggedStruct("implicit", {});
```

### `packages/core/src/modules/events/contract/schema.ts`

```ts
import { DateTime, Schema } from "effect";

import {
  hasMatchingDetailsTag,
  TaggedUnion,
} from "../../../lib/effect/index.js";
import { Id } from "../../../lib/id/service.js";
import { QuarterHourUtcFromString } from "../../../lib/schema.js";
import { LocationId } from "../../locations/contract/schema.js";
import { ImplicitEventDetails } from "./variants/implicit.js";

export const MAX_EVENT_WINDOW_DAYS = 31;

export type EventId = typeof EventId.Type;
export const EventId = Id.SchemaBranded("EventId");

export type EventDetails = typeof EventDetails.Type;
export const EventDetails = TaggedUnion([ImplicitEventDetails]);

export type EventTag = typeof EventTag.Type;
export const EventTag = Schema.Literals(EventDetails.tags);

export type Event = typeof Event.Type;
export const Event = Schema.Struct({
  id: EventId,
  _tag: EventTag,
  locationId: LocationId,
  startsAt: QuarterHourUtcFromString,
  details: EventDetails,
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
}).check(hasMatchingDetailsTag);

export type EventInsert = typeof EventInsert.Type;
export const EventInsert = Schema.Struct({
  id: EventId,
  _tag: EventTag,
  locationId: LocationId,
  startsAt: QuarterHourUtcFromString,
  details: EventDetails,
}).check(hasMatchingDetailsTag);

export type EventTimeRange = typeof EventTimeRange.Type;
export const EventTimeRange = Schema.Struct({
  from: Schema.DateTimeUtcFromString,
  to: Schema.DateTimeUtcFromString,
}).check(
  Schema.makeFilter(({ from, to }) => {
    const diffMs = DateTime.toEpochMillis(to) - DateTime.toEpochMillis(from);
    if (diffMs <= 0) return "`from` must be earlier than `to`";
    if (diffMs > MAX_EVENT_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
      return `Time range cannot exceed ${MAX_EVENT_WINDOW_DAYS} days`;
    }
    return true;
  }),
);
```

### `packages/core/src/modules/events/contract/errors.ts`

```ts
import { Schema } from "effect";

import { EventId } from "./schema.js";

export class EventNotFound extends Schema.TaggedError<EventNotFound>()(
  "EventNotFound",
  { eventId: EventId },
) {}
```

### `packages/core/src/modules/events/contract/service.ts`

```ts
import { Context, type Effect, type Schema } from "effect";

import type {
  DatabaseReadError,
  DatabaseWriteError,
} from "../../../lib/database/errors.js";
import type { QuarterHourUtc } from "../../../lib/schema.js";
import type { LocationNotFound } from "../../locations/contract/errors.js";
import type { LocationId } from "../../locations/contract/schema.js";
import type { EventWithVisits } from "../../visits/contract/schema.js";
import type { EventNotFound } from "./errors.js";
import type { Event, EventId, EventTimeRange } from "./schema.js";

export class Events extends Context.Service<
  Events,
  {
    readonly get: (
      eventId: EventId,
    ) => Effect.Effect<
      Event,
      EventNotFound | DatabaseReadError | Schema.SchemaError
    >;
    readonly listByLocation: (
      locationId: LocationId,
      range: EventTimeRange,
    ) => Effect.Effect<
      readonly EventWithVisits[],
      LocationNotFound | DatabaseReadError | Schema.SchemaError
    >;
    /** Atomically finds or creates the implicit Event for (locationId, startsAt) and locks it FOR SHARE. */
    readonly ensureImplicit: (
      locationId: LocationId,
      startsAt: QuarterHourUtc,
    ) => Effect.Effect<
      Event,
      LocationNotFound | DatabaseWriteError | Schema.SchemaError
    >;
    /** Locks the given implicit Event(s) FOR UPDATE and deletes any with 0 remaining Visits. */
    readonly cleanupEmptyImplicit: (
      eventIds: readonly EventId[],
    ) => Effect.Effect<void, DatabaseWriteError>;
  }
>()("@pawtiful/core/Events") {}
```

### `packages/core/src/modules/events/contract/sql.ts` (Pure DDL)

```ts
import { sql } from "drizzle-orm";
import {
  check,
  index,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { Schema } from "effect";

import {
  postgresTable,
  timestamps,
} from "../../../lib/database/drizzle/index.js";
import { locationsTable } from "../../locations/contract/sql.js";
import { EventDetails } from "./schema.js";

export const eventsTable = postgresTable(
  "events",
  {
    id: text().primaryKey(),
    _tag: text("_tag", { enum: EventDetails.tags }).notNull(),
    locationId: text()
      .notNull()
      .references(() => locationsTable.id, { onDelete: "restrict" }),
    startsAt: timestamp({ withTimezone: true, mode: "date" }).notNull(),
    details: jsonb()
      .notNull()
      .$type<Schema.Codec.Encoded<typeof EventDetails>>(),
    ...timestamps,
  },
  (table) => [
    // Hot path: GET /locations/:id/events?from=...&to=...
    index("events_location_id_starts_at_idx").on(
      table.locationId,
      table.startsAt,
    ),
    // At most ONE implicit Event per (locationId, startsAt); future explicit Events can coexist
    uniqueIndex("events_implicit_location_starts_at_uidx")
      .on(table.locationId, table.startsAt)
      .where(sql`${table._tag} = 'implicit'`),
    // Prevents _tag / details._tag drift at DB level
    check(
      "events_tag_matches_details_chk",
      sql`${table._tag} = ${table.details}->>'_tag'`,
    ),
    // Enforces :00, :15, :30, :45 (0 seconds/subseconds) in UTC
    check(
      "events_starts_at_quarter_hour_chk",
      sql`EXTRACT(SECOND FROM (${table.startsAt} AT TIME ZONE 'UTC')) = 0
          AND EXTRACT(MINUTE FROM (${table.startsAt} AT TIME ZONE 'UTC'))::int % 15 = 0`,
    ),
  ],
);
```

---

## Implementation Notes (`impl/`)

- **`impl/row.ts`**:
  - `fromRow(row)` decodes via `Schema.decodeEffect(Event)` (validating `details` JSONB, `hasMatchingDetailsTag`, and `QuarterHourUtc`).
  - `toInsert(input)` encodes via `Schema.encodeEffect(EventInsert)` and converts `startsAt` to `new Date(encoded.startsAt)`.
- **`impl/layer.ts`**:
  - `get`: single PK lookup → `EventNotFound` if missing.
  - `listByLocation`: verifies `locationId` exists via `Locations.get` (`LocationNotFound`), queries `eventsTable` on `events_location_id_starts_at_idx` (`startsAt >= from AND startsAt < to ORDER BY startsAt ASC, id ASC`) with nested `visits` → `user` (`id`, `name`, `image` only) + `guests` (`id`, `name`, `photo` — including archived guests on historical rows), and decodes via `EventWithVisits`.
  - `ensureImplicit`: verifies `locationId` exists, runs `INSERT INTO events ... ON CONFLICT (location_id, starts_at) WHERE _tag = 'implicit' DO NOTHING`, then `SELECT ... FROM events WHERE location_id = $1 AND starts_at = $2 AND _tag = 'implicit' FOR SHARE` (participates automatically in any enclosing `db.transaction`).
  - `cleanupEmptyImplicit`: locks matching `_tag = 'implicit'` rows `FOR UPDATE`, then deletes any with `NOT EXISTS (SELECT 1 FROM visits WHERE event_id = events.id)` (participates automatically in any enclosing `db.transaction`).

---

## Drizzle Relations Contribution (`lib/database/definitions/relations.ts`)

```ts
eventsTable: {
  location: d.one.locationsTable({ from: d.eventsTable.locationId, to: d.locationsTable.id }),
  visits: d.many.visitsTable({ from: d.eventsTable.id, to: d.visitsTable.eventId }),
},
```
