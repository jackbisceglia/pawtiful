# Entity Spec: `Guest`

Implementation spec for `packages/core/src/modules/guests/`. Read [patterns.md](./patterns.md) first for shared conventions.

---

## Locked-In Decisions

1. **ID format:** `GuestId` uses UUIDv4 (`Id`).
2. **Photo required:** `Guest.photo` is non-null `PhotoUrl` (`https://...` or `data:image/(png|jpeg|jpg|webp|avif);base64,...`), per `docs/plan.md`.
3. **Public read projection:** `PublicGuest` (`{ id, name, photo }`) sits immediately after `Guest` in `contract/schema.ts` (mirroring `PublicUser`).
4. **Soft delete (`archivedAt`):** Nullable `timestamptz` with partial index on active guests (`WHERE archived_at IS NULL`).
   - `Guests.archive(userId, guestId)` is **idempotent**: archiving an already-archived guest returns it unchanged (preserving original `archivedAt`).
   - Archiving an active guest runs in a transaction: sets `archived_at = now`, removes the guest from future `visit_guests` (`events.starts_at > now`), deletes any future `visits` left with 0 guests, and locks & deletes any implicit `events` left with 0 visits. Historical visits (`starts_at <= now`) remain untouched.
   - `Guests.update` fails with `GuestArchived` if the guest is archived.
5. **Wrong-owner access:** Collapsed into `GuestNotFound` (404) via `WHERE id = guestId AND user_id = userId` (avoids ID enumeration; no `GuestForbidden` error).
6. **Active guest cap:** Max **10** active `Guest`s per `User` (`MAX_ACTIVE_GUESTS_PER_USER = 10`; `create` fails with `GuestLimitReached`).
7. **List methods:** Explicit `listActive(userId)` and `listArchived(userId)` on `Guests` service contract (sharing an internal query helper in `impl/`).
8. **Composite FK index:** `guests_id_user_id_uidx` supports the DB-level composite ownership FK from `visit_guests (guest_id, user_id)`.

---

## Contract Files (`contract/`)

### `packages/core/src/modules/guests/contract/schema.ts`

```ts
import { Schema, Struct } from "effect";

import { Id } from "../../../lib/id/service.js";
import { fromTrimmedString, PhotoUrl } from "../../../lib/schema.js";
import { UserId } from "../../users/contract/schema.js";

export const MAX_ACTIVE_GUESTS_PER_USER = 10;

export type GuestId = typeof GuestId.Type;
export const GuestId = Id.SchemaBranded("GuestId");

export type GuestName = typeof GuestName.Type;
export const GuestName = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(80),
).pipe(Schema.brand("GuestName"));

export type Guest = typeof Guest.Type;
export const Guest = Schema.Struct({
  id: GuestId,
  userId: UserId,
  name: GuestName,
  photo: PhotoUrl,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

/** Public read projection for schedule views (mirrors PublicUser). */
export type PublicGuest = typeof PublicGuest.Type;
export const PublicGuest = Guest.mapFields(
  Struct.pick(["id", "name", "photo"]),
);

export type GuestInsert = typeof GuestInsert.Type;
export const GuestInsert = Schema.Struct({
  id: GuestId,
  userId: UserId,
  name: GuestName,
  photo: PhotoUrl,
});

export type CreateGuestInput = typeof CreateGuestInput.Type;
export const CreateGuestInput = Schema.Struct({
  name: fromTrimmedString(GuestName),
  photo: PhotoUrl,
});

export type UpdateGuestInput = typeof UpdateGuestInput.Type;
export const UpdateGuestInput = Schema.Struct({
  name: Schema.optional(fromTrimmedString(GuestName)),
  photo: Schema.optional(PhotoUrl),
});
```

### `packages/core/src/modules/guests/contract/errors.ts`

```ts
import { Schema } from "effect";

import { GuestId, MAX_ACTIVE_GUESTS_PER_USER } from "./schema.js";

export class GuestNotFound extends Schema.TaggedError<GuestNotFound>()(
  "GuestNotFound",
  { guestId: GuestId },
) {}

export class GuestArchived extends Schema.TaggedError<GuestArchived>()(
  "GuestArchived",
  { guestId: GuestId },
) {}

export class GuestLimitReached extends Schema.TaggedError<GuestLimitReached>()(
  "GuestLimitReached",
  { limit: Schema.Literal(MAX_ACTIVE_GUESTS_PER_USER) },
) {}
```

### `packages/core/src/modules/guests/contract/service.ts`

```ts
import { Context, type Effect, type Schema } from "effect";

import type {
  DatabaseReadError,
  DatabaseTransactionError,
  DatabaseWriteError,
} from "../../../lib/database/errors.js";
import type { UserId } from "../../users/contract/schema.js";
import type {
  GuestArchived,
  GuestLimitReached,
  GuestNotFound,
} from "./errors.js";
import type {
  CreateGuestInput,
  Guest,
  GuestId,
  UpdateGuestInput,
} from "./schema.js";

export class Guests extends Context.Service<
  Guests,
  {
    readonly listActive: (
      userId: UserId,
    ) => Effect.Effect<
      readonly Guest[],
      DatabaseReadError | Schema.SchemaError
    >;
    readonly listArchived: (
      userId: UserId,
    ) => Effect.Effect<
      readonly Guest[],
      DatabaseReadError | Schema.SchemaError
    >;
    readonly create: (
      userId: UserId,
      input: CreateGuestInput,
    ) => Effect.Effect<
      Guest,
      | GuestLimitReached
      | DatabaseReadError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
    readonly update: (
      userId: UserId,
      guestId: GuestId,
      input: UpdateGuestInput,
    ) => Effect.Effect<
      Guest,
      | GuestNotFound
      | GuestArchived
      | DatabaseReadError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
    readonly archive: (
      userId: UserId,
      guestId: GuestId,
    ) => Effect.Effect<
      Guest,
      | GuestNotFound
      | DatabaseTransactionError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
  }
>()("@pawtiful/core/Guests") {}
```

### `packages/core/src/modules/guests/contract/sql.ts` (Pure DDL)

```ts
import { sql } from "drizzle-orm";
import { index, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import {
  postgresTable,
  timestamps,
} from "../../../lib/database/drizzle/index.js";
import { usersTable } from "../../users/contract/sql.js";

export const guestsTable = postgresTable(
  "guests",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: text().notNull(),
    photo: text().notNull(),
    archivedAt: timestamp({ withTimezone: true, mode: "date" }),
    ...timestamps,
  },
  (table) => [
    index("guests_user_id_idx").on(table.userId),
    index("guests_user_id_active_idx")
      .on(table.userId)
      .where(sql`${table.archivedAt} IS NULL`),
    // Supports composite FK ownership enforcement from visit_guests
    uniqueIndex("guests_id_user_id_uidx").on(table.id, table.userId),
  ],
);
```

---

## Implementation Notes (`impl/`)

- **`impl/row.ts`**: `fromRow(row: typeof guestsTable.$inferSelect)` decodes via `Schema.decodeEffect(Guest)`; `toInsert(input: GuestInsert)` encodes via `Schema.encodeEffect(GuestInsert)`.
- **`impl/layer.ts`**:
  - `listActive` and `listArchived` delegate to one internal query helper filtering `archivedAt IS NULL` vs `IS NOT NULL`.
  - `create` counts active guests for `userId` (within a transaction locking the user row or counting active rows) and fails with `GuestLimitReached` when `>= MAX_ACTIVE_GUESTS_PER_USER`.
  - `update` checks ownership (`GuestNotFound`) and active status (`GuestArchived`).
  - `archive` runs in a transaction: locks guest row (`FOR UPDATE`), returns unchanged if already archived (idempotent), otherwise sets `archivedAt = now`, removes future `visit_guests` (`events.starts_at > now`), deletes emptied future `visits`, and calls `Events.cleanupEmptyImplicit(eventIds)`.

---

## Drizzle Relations Contribution (`lib/database/definitions/relations.ts`)

```ts
guestsTable: {
  user: d.one.usersTable({ from: d.guestsTable.userId, to: d.usersTable.id }),
  visitGuests: d.many.visitGuestsTable({ from: d.guestsTable.id, to: d.visitGuestsTable.guestId }),
},
```
