# Core entity plan

Implementation plan for `@pawtiful/core`. Start with the shared module patterns, then read the relevant entity spec.

## Index

- [Shared module patterns](#shared-module-patterns)
- [User and Better Auth](#user-and-better-auth)
- [Guest](#guest)
- [Location](#location)
- [Event](#event)
- [Visit](#visit)

## Related decisions and follow-ups

- [ADR 0003 — Organize Core Modules into `contract/` and `impl/`](../adr/0003-module-contract-impl-layout.md)
- **Follow-ups (done in the implementation PR):**
  - `DISPLAY_ID_LENGTH` is `12` in `packages/core/src/lib/display-id/service.ts` (+ `id.test.ts`).
  - `docs/plan.md` §3–5 reflect Password signup + Password/Email OTP login, UUIDv4 (`Id`) vs 12-char `DisplayId` on `Location`, and flat address + `timezone` on `Location`.
  - The `pawtiful` oxlint plugin (`tooling/oxlint-plugins/pawtiful/`) enforces `type-before-value`, `module-structure`, and `contract-imports`.
  - **Schedule query count:** `Locations.getWithSchedule` runs one relational query rooted at `locations` (`locations → events → visits → user/guests`). No row means `LocationNotFound`, so the separate Location lookup the Event spec describes is not needed. `Events.getOrCreateImplicit` likewise maps the `events.location_id` FK violation to `LocationNotFound` instead of reading the Location first.
- **Where the implementation intentionally differs from the specs below:**
  - Service error channels use `DatabaseError` (`EffectDrizzleQueryError | SqlError`, `lib/database/errors.ts`) instead of `DatabaseReadError` / `DatabaseWriteError` / `DatabaseTransactionError`; constraint names are matched with `isConstraintViolation`.
  - Error classes carry the `{ readonly brand: unique symbol }` type argument, matching existing `Schema.TaggedError` usage.
  - Better Auth owns registration. Users manages profile updates and account deletion. The Better Auth profile update endpoint is disabled.
  - Location reads return viewer-specific saved state: `Locations.get(locationId, viewerId)` and `Locations.list(viewerId)` accept `Option<UserId>` and return `LocationWithViewer` (`Location` plus `viewer: Option<{ userId, saved }>`), while `listSaved`, `save`, and `unsave` manage per-User saved Locations in `saved_locations`. The original `Locations.list` was an `Effect` value rather than a function; it now takes the optional viewer.
  - `Visits` inputs are named schemas in `visits/contract/schema.ts` (`ScheduleVisitInput`, `JoinEventInput`, `RescheduleVisitInput`).
  - `events_starts_at_half_hour_chk` is `EXTRACT(EPOCH FROM starts_at) % 1800 = 0`, which also rejects sub-second values.

---

## Shared module patterns

Shared architecture and coding conventions for every entity implementation thread in `@pawtiful/core`. See also [ADR 0001](../adr/0001-generic-domain-entities.md), [ADR 0002](../adr/0002-discriminated-union-events.md), [ADR 0003](../adr/0003-module-contract-impl-layout.md), and [GLOSSARY.md](../GLOSSARY.md).

---

### 1. Module Folder Structure (`contract/` + optional `impl/`)

Every module under `packages/core/src/modules/<module>/` may have **only** `contract/` and (optionally) `impl/` at its top level:

```text
packages/core/src/modules/<module>/
├── contract/         # 100% declarative contracts (zero executable functions)
│   ├── schema.ts     # Pure Effect v4 domain schemas (browser-safe; ZERO Drizzle/sql imports)
│   ├── errors.ts     # Pure Effect Schema.TaggedError definitions (browser-safe)
│   ├── service.ts    # Context.Service tag & interface (depends only on contract/ + lib errors)
│   ├── sql.ts        # Pure Drizzle table DDL (*Table only; zero runtime mapping code)
│   └── variants/     # Optional; discriminated union variant schemas (e.g. events/contract/variants/)
└── impl/             # Optional; strictly private executable code (omit for contract-only modules)
    ├── row.ts        # Validated fromRow / toInsert codecs (Schema.decodeEffect / encodeEffect)
    ├── layer.ts      # Layer implementation of contract/service.ts (business logic)
    └── __tests__/    # Unit & integration tests
```

#### Rules
- **Contract-only modules:** Modules whose runtime lives outside `@pawtiful/core` (such as `modules/api/contract/` and `modules/auth/contract/`) omit `impl/`—their runtime implementations live in `packages/api/src/`.
- **Strict `impl/` privacy:** Nothing outside a module may import from another module's `impl/` (except top-level app/worker/test Layer composition). Sibling `impl/layer.ts` files import other modules' `contract/service.ts` (or `contract/sql.ts` when sharing a DB transaction).
- **No barrel `contract/index.ts` re-exporting `sql.ts`:** Always import `.../contract/schema.js` vs `.../contract/sql.js` directly so browser bundles (`packages/web`) never pull in `drizzle-orm`.

---

### 2. Type-before-Data & Lint Enforcement (`oxlint` `jsPlugins`)

1. **Type before Data (`type-before-value`):** Companion type aliases always precede their runtime value declaration:
   ```ts
   export type UserId = typeof UserId.Type;
   export const UserId = Id.SchemaBranded("UserId");
   ```
2. **Module structure (`module-structure`):**
   - Only `contract/` and `impl/` allowed directly under `packages/core/src/modules/<module>/` (`impl/` optional).
   - `schema.ts`, `errors.ts`, `service.ts`, `sql.ts` only under `contract/`; `row.ts` and `layer.ts` only under `impl/`.
3. **Import boundaries:**
   - `**/contract/schema.ts`, `**/contract/errors.ts`, and `**/modules/api/contract/**` cannot import `drizzle-orm*`, `*/sql*`, or `*/impl/*`.
   - No cross-module imports into `*/impl/*`.

---

### 3. Effect Schema ↔ Drizzle Boundary (`impl/row.ts`)

We decouple domain Effect schemas (`contract/schema.ts`) from Drizzle tables (`contract/sql.ts`) and bridge them in `impl/row.ts` with **validated** codecs—no `drizzle-orm/effect-schema` `createSelectSchema` / `TableSchemasMatch` boilerplate, and no blind `.$type<>()` trust on reads:

- **Domain schemas (`contract/schema.ts`)** use JSON-native `Schema.DateTimeUtcFromString`, making them directly reusable across services, `modules/api/contract/`, and `packages/web`.
- **Table DDL (`contract/sql.ts`)** exports pure Drizzle `*Table` definitions only.
- **`impl/row.ts`**:
  - `fromRow(row: typeof table.$inferSelect)` passes a strictly typed `Entity["Encoded"]` object into `Schema.decodeEffect(Entity)`:
    - Compile-time drift detection on **both** ends (Drizzle table columns on input; `Entity["Encoded"]` keys/types on output).
    - Full runtime validation on every SQL read (branded IDs, string checks, JSONB unions).
  - `toInsert(input: EntityInsert)` encodes via `Schema.encodeEffect(EntityInsert)` into `typeof table.$inferInsert` (using `exactOptional` from `packages/core/src/lib/utils.ts` for optional columns under `exactOptionalPropertyTypes: true`).

---

### 4. ID Strategy

| Primitive | Format | Validation | Used By |
| --- | --- | --- | --- |
| `Id` (`lib/id/service.ts`) | UUIDv4 (36 chars) | `Schema.isUUID()` | `UserId`, `GuestId`, `EventId`, `VisitId`, Better Auth tables |
| `DisplayId` (`lib/display-id/service.ts`) | NanoID (12 chars, `[A-Za-z0-9_-]{12}`) | `Schema.isPattern(/^[A-Za-z0-9_-]{12}$/)` | `LocationId` (public park URLs & QR codes) |

- All PK/FK columns use `text()` in PostgreSQL.
- Seeded `Location`s (starting with Griggs Park) use committed, deterministic 12-char `DisplayId` constants synced from `@pawtiful/catalog` via `Locations.upsert` (`onConflictDoUpdate` on `locationsTable.id`). The earlier `onConflictDoNothing` plan was superseded so catalog edits can refresh existing rows; future runtime inserts retry up to 3× on PK `UniqueViolation`.
- *(Implementation note: update `DISPLAY_ID_LENGTH` from `21` → `12` and `DISPLAY_ID_PATTERN` in `packages/core/src/lib/display-id/service.ts` + `packages/core/src/lib/__tests__/id.test.ts`.)*

---

### 5. Shared Persistence & Schema Primitives

#### Drizzle helpers (`packages/core/src/lib/database/drizzle/index.ts`)
```ts
import { pgTableCreator, timestamp } from "drizzle-orm/pg-core";

export const postgresTable = pgTableCreator((name) => name, "snake_case");

export const timestamps = {
  createdAt: timestamp({ withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp({ withTimezone: true, mode: "date" })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};
```

#### Shared value objects (`packages/core/src/lib/schema.ts`)
```ts
import { DateTime, Schema } from "effect";
import * as SchemaTransformation from "effect/SchemaTransformation";

/** Trims incoming raw string inputs before validating against a branded string schema. */
export const fromTrimmedString = <S extends Schema.Schema<string>>(target: S) =>
  Schema.String.pipe(
    Schema.decode(SchemaTransformation.trim()),
    Schema.decodeTo(target),
  );

const HTTPS_URL_PATTERN = /^https:\/\/\S+$/i;
const BASE64_IMAGE_DATA_URI_PATTERN =
  /^data:image\/(?:png|jpeg|jpg|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_PHOTO_LENGTH = 1_500_000; // ~1 MB decoded image cap for inline base64

export type PhotoUrl = typeof PhotoUrl.Type;
export const PhotoUrl = Schema.String.check(
  Schema.isMaxLength(MAX_PHOTO_LENGTH),
  Schema.makeFilter(
    (value) =>
      HTTPS_URL_PATTERN.test(value) ||
      BASE64_IMAGE_DATA_URI_PATTERN.test(value) ||
      "Photo must be an https:// URL or base64 image data URI",
  ),
).pipe(Schema.brand("PhotoUrl"));

export const isHalfHourBoundary = Schema.makeFilter(
  (dt: DateTime.Utc) =>
    DateTime.toEpochMillis(dt) % (30 * 60 * 1000) === 0 ||
    "Timestamp must fall on a 30-minute boundary (:00, :30)",
);

export type HalfHourUtc = typeof HalfHourUtcFromString.Type;
export const HalfHourUtcFromString = Schema.DateTimeUtcFromString.check(
  isHalfHourBoundary,
);
```

#### Schema & Error Naming Conventions
- **Generic CRUD vs. handler-specific schemas:** Core entity schemas, `Public*` projections, and generic CRUD input/insert schemas (`User`, `PublicUser`, `UpdateUserInput`, etc.) live in `modules/<entity>/contract/schema.ts`. Endpoint/handler-specific request & response DTOs live in `modules/api/contract/`.
- **Error naming (`<Entity><Condition>`):** Domain errors in `contract/errors.ts` always start with the canonical entity name and omit the `Error` suffix (`UserNotFound`, `GuestNotFound`, `GuestArchived`, `GuestLimitReached`, `LocationNotFound`, `EventNotFound`, `VisitNotFound`, `VisitAlreadyExists`, `VisitGuestsInvalid`, `VisitAlreadyPassed`). Infrastructure errors keep the `Error` suffix (`DatabaseReadError`, `AuthRequestError`).
- **Service method naming:** Keep method names concise—avoid redundant entity/user suffixes like `ForUser` (`Guests.listActive(userId)`, `Guests.listArchived(userId)`, `Visits.listUpcoming(userId)`).
- **Account deletion:** Removing a User permanently deletes their Guests and Visits. Archiving an individual Guest preserves past attendance.
- **Guest archival:** Repeated archival preserves the original `archivedAt`. Updating an archived Guest fails with `GuestArchived`.
- **Private resource ownership:** Attempting to mutate another user's private resource returns `<Entity>NotFound` (404) rather than `*Forbidden` (403), avoiding ID enumeration.

- **Cross-service transactions:** `drizzle-orm/effect-postgres`'s `db.transaction(...)` uses `@effect/sql`'s `client.withTransaction(...)`, which automatically propagates the active transaction via Effect Fiber context to any service sharing `Database`. Services can therefore call sibling services (e.g., `Events.getOrCreateImplicit`, `Events.cleanupEmptyImplicit`) inside a transaction without duplicating table SQL.

#### Database Registry (`packages/core/src/lib/database/definitions/`)
- `schema.ts`: re-exports every `*Table` from `modules/*/contract/sql.ts`.
- `relations.ts`: Drizzle v1 `defineRelations(schema, (d) => ({ ... }))`.

---

## User and Better Auth

Implementation spec for `packages/core/src/modules/users/` and `packages/core/src/modules/auth/`. Read [patterns.md](#shared-module-patterns) first for shared conventions.

---

### Locked-In Decisions

1. **ID format:** `UserId` and all Better Auth rows use UUIDv4 (`Id`).
2. **Authentication flow (Password signup + Password or Email OTP login):**
   - Explicit signup collects **Email + Display Name + Password** (`emailAndPassword: { enabled: true }` in Better Auth; hashed password stored in `auth_accounts.password`).
   - Returning users can sign in with **Password** or **Email OTP** (`emailOTP({ disableSignUp: true, storeOTP: "hashed" })`; hashed OTP stored in `auth_verifications`).
   - Because signup is explicit, `users.name` (`User.displayName`) is **`NOT NULL`**.
   - *(Note: update `docs/plan.md` §3 from "passwordless-only" to "explicit password signup + password or email OTP login".)*
3. **Better Auth column compatibility:** `usersTable` uses Better Auth's native `name` and `image` columns (zero custom field-mapping config), while `impl/row.ts` maps them cleanly to `User.displayName` and `User.photo`.
4. **Public read projection:** `PublicUser` (`{ id, displayName, photo }`) is declared immediately after `User` in `contract/schema.ts` for unauthenticated schedule views (omitting `email`, `emailVerified`, and timestamps).
5. **Photo format:** `User.photo` is optional (`PhotoUrl | null`), accepting either `https://...` or `data:image/(png|jpeg|jpg|webp|avif);base64,...` (defined in `packages/core/src/lib/schema.ts`).
6. **Account deletion:** `Users.remove(userId)` deletes the User, sessions, authentication accounts, Guests and all Visits in one transaction. It removes implicit Events left empty and frees the email address for registration.

---

### Contract Files (`contract/`)

#### `packages/core/src/modules/users/contract/schema.ts`

```ts
import { Schema, Struct } from "effect";
import * as SchemaTransformation from "effect/SchemaTransformation";

import { Id } from "../../../lib/id/service.js";
import { fromTrimmedString, PhotoUrl } from "../../../lib/schema.js";

export type UserId = typeof UserId.Type;
export const UserId = Id.SchemaBranded("UserId");

export type EmailAddress = typeof EmailAddress.Type;
export const EmailAddress = Schema.String.check(
  Schema.isPattern(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, {
    identifier: "EmailAddress",
    description: "an email address",
  }),
).pipe(Schema.brand("EmailAddress"));

export const EmailAddressFromString = Schema.String.pipe(
  Schema.decode(
    SchemaTransformation.composeTransformation(
      SchemaTransformation.trim(),
      SchemaTransformation.toLowerCase(),
    ),
  ),
  Schema.decodeTo(EmailAddress),
);

export type DisplayName = typeof DisplayName.Type;
export const DisplayName = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(80),
).pipe(Schema.brand("DisplayName"));

export type User = typeof User.Type;
export const User = Schema.Struct({
  id: UserId,
  email: EmailAddress,
  emailVerified: Schema.Boolean,
  displayName: DisplayName,
  photo: Schema.NullOr(PhotoUrl),
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

/** Public read projection for unauthenticated schedule views (omits PII/auth fields). */
export type PublicUser = typeof PublicUser.Type;
export const PublicUser = User.mapFields(
  Struct.pick(["id", "displayName", "photo"]),
);

export type UpdateUserInput = typeof UpdateUserInput.Type;
export const UpdateUserInput = Schema.Struct({
  displayName: Schema.optional(fromTrimmedString(DisplayName)),
  photo: Schema.optional(Schema.NullOr(PhotoUrl)),
});
```

#### `packages/core/src/modules/users/contract/errors.ts`

```ts
import { Schema } from "effect";

import { UserId } from "./schema.js";

export class UserNotFound extends Schema.TaggedError<UserNotFound>()(
  "UserNotFound",
  {
    userId: UserId,
  },
) {}
```

#### `packages/core/src/modules/users/contract/service.ts`

```ts
import { Context, type Effect, type Schema } from "effect";

import type {
  DatabaseReadError,
  DatabaseTransactionError,
  DatabaseWriteError,
} from "../../../lib/database/errors.js";
import type {
  UserNotFound,
} from "./errors.js";
import type {
  UpdateUserInput,
  User,
  UserId,
} from "./schema.js";

export class Users extends Context.Service<
  Users,
  {
    readonly get: (
      userId: UserId,
    ) => Effect.Effect<
      User,
      UserNotFound | DatabaseReadError | Schema.SchemaError
    >;
    readonly update: (
      userId: UserId,
      input: UpdateUserInput,
    ) => Effect.Effect<
      User,
      | UserNotFound
      | DatabaseReadError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
    readonly remove: (
      userId: UserId,
    ) => Effect.Effect<
      void,
      | UserNotFound
      | DatabaseTransactionError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
  }
>()("@pawtiful/core/Users") {}
```

#### `packages/core/src/modules/users/contract/sql.ts` (Pure DDL)

```ts
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import {
  postgresTable,
  timestamps,
} from "../../../lib/database/drizzle/index.js";

export const usersTable = postgresTable(
  "users",
  {
    id: text().primaryKey(),
    email: text().notNull(),
    emailVerified: boolean().default(false).notNull(),
    // Native Better Auth column names (`name`, `image`) mapped via impl/row.ts
    name: text().notNull(),
    image: text(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("users_email_idx").on(table.email),
    check("users_email_lowercase_chk", sql`${table.email} = lower(${table.email})`),
  ],
);
```

#### `packages/core/src/modules/auth/contract/sql.ts` (Contract-Only in `core`)

Better Auth runtime wiring lives in `packages/api/src/auth/auth.ts` (`drizzleAdapter` binding `user: usersTable`, `session: authSessionsTable`, `account: authAccountsTable`, `verification: authVerificationsTable`, with `emailAndPassword` + `emailOTP({ disableSignUp: true, storeOTP: "hashed" })`).

```ts
import { index, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import {
  postgresTable,
  timestamps,
} from "../../../lib/database/drizzle/index.js";
import { usersTable } from "../../users/contract/sql.js";

export const authSessionsTable = postgresTable(
  "auth_sessions",
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true, mode: "date" }).notNull(),
    token: text().notNull(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("auth_sessions_token_idx").on(table.token),
    index("auth_sessions_user_id_idx").on(table.userId),
  ],
);

export const authAccountsTable = postgresTable(
  "auth_accounts",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true, mode: "date" }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true, mode: "date" }),
    scope: text(),
    password: text(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("auth_accounts_provider_account_id_idx").on(
      table.providerId,
      table.accountId,
    ),
    index("auth_accounts_user_id_idx").on(table.userId),
  ],
);

export const authVerificationsTable = postgresTable(
  "auth_verifications",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true, mode: "date" }).notNull(),
    ...timestamps,
  },
  (table) => [index("auth_verifications_identifier_idx").on(table.identifier)],
);
```

---

### Implementation Notes (`impl/`)

- **`impl/row.ts`**: `fromRow(row: typeof usersTable.$inferSelect)` decodes via `Schema.decodeEffect(User)` mapping `name -> displayName` and `image -> photo`.
- **`impl/layer.ts`**: Implements `get`, `update` and `remove`. Removal captures affected Event IDs before cascading the deletion and calls `Events.cleanupEmptyImplicit` in the same transaction.

---

### Drizzle Relations Contribution (`lib/database/definitions/relations.ts`)

```ts
usersTable: {
  authSessions: d.many.authSessionsTable({ from: d.usersTable.id, to: d.authSessionsTable.userId }),
  authAccounts: d.many.authAccountsTable({ from: d.usersTable.id, to: d.authAccountsTable.userId }),
  guests: d.many.guestsTable({ from: d.usersTable.id, to: d.guestsTable.userId }),
  visits: d.many.visitsTable({ from: d.usersTable.id, to: d.visitsTable.userId }),
},
authSessionsTable: {
  user: d.one.usersTable({ from: d.authSessionsTable.userId, to: d.usersTable.id }),
},
authAccountsTable: {
  user: d.one.usersTable({ from: d.authAccountsTable.userId, to: d.usersTable.id }),
},
```

---

## Guest

Implementation spec for `packages/core/src/modules/guests/`. Read [patterns.md](#shared-module-patterns) first for shared conventions.

---

### Locked-In Decisions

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

### Contract Files (`contract/`)

#### `packages/core/src/modules/guests/contract/schema.ts`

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

#### `packages/core/src/modules/guests/contract/errors.ts`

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

#### `packages/core/src/modules/guests/contract/service.ts`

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

#### `packages/core/src/modules/guests/contract/sql.ts` (Pure DDL)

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

### Implementation Notes (`impl/`)

- **`impl/row.ts`**: `fromRow(row: typeof guestsTable.$inferSelect)` decodes via `Schema.decodeEffect(Guest)`; `toInsert(input: GuestInsert)` encodes via `Schema.encodeEffect(GuestInsert)`.
- **`impl/layer.ts`**:
  - `listActive` and `listArchived` delegate to one internal query helper filtering `archivedAt IS NULL` vs `IS NOT NULL`.
  - `create` counts active guests for `userId` (within a transaction locking the user row or counting active rows) and fails with `GuestLimitReached` when `>= MAX_ACTIVE_GUESTS_PER_USER`.
  - `update` checks ownership (`GuestNotFound`) and active status (`GuestArchived`).
  - `archive` locks the User, then the owned Guest, in one transaction. It preserves the original archive time on repeat calls. Otherwise it sets `archivedAt` and calls `Visits.removeGuestFromFuture` to remove future links, cancel emptied Visits and clean up implicit Events.

---

### Drizzle Relations Contribution (`lib/database/definitions/relations.ts`)

```ts
guestsTable: {
  user: d.one.usersTable({ from: d.guestsTable.userId, to: d.usersTable.id }),
  visitGuests: d.many.visitGuestsTable({ from: d.guestsTable.id, to: d.visitGuestsTable.guestId }),
},
```

---

## Location

Implementation spec for `packages/core/src/modules/locations/`. Read [patterns.md](#shared-module-patterns) first for shared conventions.

---

### Locked-In Decisions

1. **ID format:** `LocationId` uses **12-char `DisplayId`** (NanoID `[A-Za-z0-9_-]{12}`, 72 bits entropy — compact for park QR codes & URLs). Seeded parks (starting with **Griggs Park**) come from committed `@pawtiful/catalog` entries with hardcoded 12-char constants; `syncLocations` calls `Locations.upsert` (`onConflictDoUpdate` on `locationsTable.id`) in a transaction so catalog edits refresh existing rows while preserving `createdAt`. Any future runtime creation retries up to 3× on PK `UniqueViolation`.
   - *(Requires updating `DISPLAY_ID_LENGTH` from `21` → `12` in `packages/core/src/lib/display-id/service.ts` and `packages/core/src/lib/__tests__/id.test.ts`.)*
2. **Flat address columns:** `address` (nullable street/display address for parks without a street number), `city`, `region` (e.g. `"MA"`), `zip` (e.g. `"02446"`, string to preserve leading zeros), and `country` (ISO 3166-1 alpha-2, e.g. `"US"`). Flat columns avoid an extra table or JSONB column while supporting direct indexing on `zip` and `(city, region)`.
3. **Coordinates & timezone:** `latitude` / `longitude` stored as `doublePrecision` with DB range `CHECK` constraints (`[-90, 90]` / `[-180, 180]`), plus IANA `timezone` (e.g. `"America/New_York"`) so park-local day queries and displayed times always reflect the park's local time regardless of viewer timezone.
4. **Viewer projection & saved Locations:** `LocationWithViewer` extends `Location` with `viewer: Option<{ userId, saved }>`; signed-out reads decode `viewer` as `Option.none()` (serialized as `null`), while signed-in reads return the session User's `userId` and whether that Location is saved. `saved_locations` has composite primary key `(userId, locationId)`, cascades when either the User or Location is deleted, and backs `listSaved(userId)`, `save(userId, locationId)`, and `unsave(userId, locationId)`. `save` is idempotent via `onConflictDoNothing` (a missing Location FK maps to `LocationNotFound`); `unsave` is idempotent. `getWithSchedule` remains public and returns plain `LocationWithSchedule` without viewer data.
5. **Service methods:** `get(locationId, viewerId)`, `getWithSchedule(locationId, day)`, `list(viewerId)`, `listSaved(userId)`, `save(userId, locationId)`, `unsave(userId, locationId)`, and `upsert` (used by catalog sync and future admin tooling).
6. **Deferred post-MVP:** `characteristics` and admin timed notes stay out of MVP per `docs/plan.md` §7.

---

### Contract Files (`contract/`)

#### `packages/core/src/modules/locations/contract/schema.ts`

```ts
import { Schema } from "effect";

import { DisplayId } from "../../../lib/display-id/service.js";
import { UserId } from "../../users/contract/schema.js";

export type LocationId = typeof LocationId.Type;
export const LocationId = DisplayId.SchemaBranded("LocationId");

export type LocationTitle = typeof LocationTitle.Type;
export const LocationTitle = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(120),
).pipe(Schema.brand("LocationTitle"));

const boundedText = (maxLength: number) =>
  Schema.String.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(maxLength),
  );

export type LocationAddress = typeof LocationAddress.Type;
export const LocationAddress = boundedText(160);

export type LocationCity = typeof LocationCity.Type;
export const LocationCity = boundedText(100);

export type LocationRegion = typeof LocationRegion.Type;
export const LocationRegion = boundedText(100);

export type ZipCode = typeof ZipCode.Type;
export const ZipCode = boundedText(20).pipe(Schema.brand("ZipCode"));

export type CountryCode = typeof CountryCode.Type;
export const CountryCode = Schema.String.check(
  Schema.isPattern(/^[A-Z]{2}$/, {
    identifier: "CountryCode",
    description: "ISO 3166-1 alpha-2 country code (e.g. US)",
  }),
).pipe(Schema.brand("CountryCode"));

export type Latitude = typeof Latitude.Type;
export const Latitude = Schema.Finite.check(
  Schema.isBetween({ minimum: -90, maximum: 90 }),
).pipe(Schema.brand("Latitude"));

export type Longitude = typeof Longitude.Type;
export const Longitude = Schema.Finite.check(
  Schema.isBetween({ minimum: -180, maximum: 180 }),
).pipe(Schema.brand("Longitude"));

const locationFields = {
  id: LocationId,
  title: LocationTitle,
  address: Schema.NullOr(LocationAddress),
  city: LocationCity,
  region: LocationRegion,
  zip: ZipCode,
  country: CountryCode,
  latitude: Latitude,
  longitude: Longitude,
  timezone: Schema.TimeZoneNamedFromString,
};

export type Location = typeof Location.Type;
export const Location = Schema.Struct({
  ...locationFields,
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

const LocationViewer = Schema.Struct({
  userId: UserId,
  saved: Schema.Boolean,
});

export type LocationWithViewer = typeof LocationWithViewer.Type;
export const LocationWithViewer = Schema.Struct({
  ...Location.fields,
  viewer: Schema.OptionFromNullOr(LocationViewer),
});

export type LocationInsert = typeof LocationInsert.Type;
export const LocationInsert = Schema.Struct(locationFields);
```

#### `packages/core/src/modules/locations/contract/errors.ts`

```ts
import { Schema } from "effect";

import { LocationId } from "./schema.js";

export class LocationNotFound extends Schema.TaggedError<LocationNotFound>()(
  "LocationNotFound",
  { locationId: LocationId },
) {}
```

#### `packages/core/src/modules/locations/contract/service.ts`

```ts
import { Context, type Effect, type Option, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { Day } from "../../../lib/schema.js";
import type { UserId } from "../../users/contract/schema.js";
import type { LocationNotFound } from "./errors.js";
import type { LocationWithSchedule } from "./schedule.js";
import type {
  Location,
  LocationId,
  LocationInsert,
  LocationWithViewer,
} from "./schema.js";

export class Locations extends Context.Service<
  Locations,
  {
    readonly get: (
      locationId: LocationId,
      viewerId: Option.Option<UserId>,
    ) => Effect.Effect<
      LocationWithViewer,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    /** Returns the Location and its public schedule, ordered by Event start time for one local day (default today). */
    readonly getWithSchedule: (
      locationId: LocationId,
      day?: Day,
    ) => Effect.Effect<
      LocationWithSchedule,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    readonly list: (
      viewerId: Option.Option<UserId>,
    ) => Effect.Effect<
      readonly LocationWithViewer[],
      DatabaseError | Schema.SchemaError
    >;
    readonly listSaved: (
      userId: UserId,
    ) => Effect.Effect<readonly Location[], DatabaseError | Schema.SchemaError>;
    readonly save: (
      userId: UserId,
      locationId: LocationId,
    ) => Effect.Effect<void, LocationNotFound | DatabaseError>;
    readonly unsave: (
      userId: UserId,
      locationId: LocationId,
    ) => Effect.Effect<void, DatabaseError>;
    readonly upsert: (
      input: LocationInsert,
    ) => Effect.Effect<Location, DatabaseError | Schema.SchemaError>;
  }
>()("@pawtiful/core/Locations") {}
```

#### `packages/core/src/modules/locations/contract/sql.ts` (Pure DDL)

```ts
import { sql } from "drizzle-orm";
import {
  check,
  doublePrecision,
  index,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";

import {
  postgresTable,
  timestamps,
} from "../../../lib/database/drizzle/index.js";
import { usersTable } from "../../users/contract/sql.js";

export const locationsTable = postgresTable(
  "locations",
  {
    id: text().primaryKey(),
    title: text().notNull(),
    address: text(),
    city: text().notNull(),
    region: text().notNull(),
    zip: text().notNull(),
    country: text().notNull(),
    latitude: doublePrecision().notNull(),
    longitude: doublePrecision().notNull(),
    timezone: text().notNull(),
    ...timestamps,
  },
  (table) => [
    index("locations_zip_idx").on(table.zip),
    index("locations_city_region_idx").on(table.city, table.region),
    check(
      "locations_latitude_chk",
      sql`${table.latitude} >= -90 AND ${table.latitude} <= 90`,
    ),
    check(
      "locations_longitude_chk",
      sql`${table.longitude} >= -180 AND ${table.longitude} <= 180`,
    ),
  ],
);

export const savedLocationsTable = postgresTable(
  "saved_locations",
  {
    userId: text()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    locationId: text()
      .notNull()
      .references(() => locationsTable.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.locationId] }),
    index("saved_locations_location_id_idx").on(table.locationId),
  ],
);
```

---

### Implementation Notes (`impl/`)

- **`impl/row.ts`**: `fromRow(row)` decodes via `Schema.decodeEffect(Location)`, `fromRows(rows)` decodes a list, `fromRowWithViewer(row, viewerId)` adds `viewer: null` or `{ userId, saved }` before decoding `LocationWithViewer`, `fromRowWithSchedule(row)` decodes `LocationWithSchedule` from the relational query, and `toInsert(input)` encodes via `Schema.encodeEffect(LocationInsert)`.
- **`impl/layer.ts`**: Implements `LocationsLayer`:
  - `get(locationId, viewerId)` runs a single `findFirst` with a `saved` exists subquery over `saved_locations` for the viewer (`false` SQL when signed out) and returns `LocationNotFound` if missing.
  - `list(viewerId)` runs `findMany` ordered by `title asc, id asc` with the same viewer `saved` extra and decodes each row as `LocationWithViewer`.
  - `listSaved(userId)` returns the User’s saved `Location`s ordered by `title asc, id asc`.
  - `save(userId, locationId)` inserts into `saved_locations` with `onConflictDoNothing`; only the Location FK violation maps to `LocationNotFound` (a missing User remains a database error). `unsave(userId, locationId)` deletes the matching pair and is idempotent.
  - `getWithSchedule(locationId, day)` returns the Location with a `schedule` of public Events and their Visits in start-time order for the requested day in the Location’s timezone, defaulting to today. A missing Location fails with `LocationNotFound`.
  - `upsert(input)` uses `onConflictDoUpdate` targeting `locationsTable.id` and sets all non-id fields, preserving `createdAt` and bumping `updatedAt` for idempotent catalog sync and future admin tooling.

---

### Drizzle Relations Contribution (`lib/database/definitions/relations.ts`)

```ts
usersTable: {
  savedLocations: r.many.locationsTable({
    from: r.usersTable.id.through(r.savedLocationsTable.userId),
    to: r.locationsTable.id.through(r.savedLocationsTable.locationId),
  }),
},
locationsTable: {
  savedBy: r.many.usersTable({
    from: r.locationsTable.id.through(r.savedLocationsTable.locationId),
    to: r.usersTable.id.through(r.savedLocationsTable.userId),
  }),
  events: r.many.eventsTable({ from: r.locationsTable.id, to: r.eventsTable.locationId }),
},
```

---

## Event

Implementation spec for `packages/core/src/modules/events/`. Read [patterns.md](#shared-module-patterns) and [ADR 0002](../adr/0002-discriminated-union-events.md) first for shared conventions.

---

### Locked-In Decisions

1. **ID format:** `EventId` uses UUIDv4 (`Id`).
2. **Discriminated union (`_tag` + `details: jsonb`):**
   - Variant schemas live under `contract/variants/` (starting with `contract/variants/implicit.ts`; future hosted events add `contract/variants/explicit.ts`).
   - `EventDetails = TaggedUnion([ImplicitEventDetails])` keeps `EventDetails.tags` synced automatically between Drizzle's `_tag` enum column and Effect's `EventTag`.
   - Enforced at both Effect Schema (`hasMatchingDetailsTag`) and Postgres (`CHECK (_tag = details->>'_tag')`).
3. **30-minute `startsAt` snapping & `timestamptz`:**
   - Stored as PostgreSQL `timestamp({ withTimezone: true, mode: "date" })` for native range scans and a DB-level `CHECK` constraint enforcing `:00` and `:30` with zero seconds/subseconds in UTC.
   - Domain `Event.startsAt` uses `HalfHourUtcFromString` (JSON ISO-8601 string), bridged by `impl/row.ts`.
4. **Partial unique index for implicit events:**
   - `uniqueIndex("events_implicit_location_starts_at_uidx").on(table.locationId, table.startsAt).where(sql\`${table._tag} = 'implicit'\`)` guarantees at most one implicit `Event` per `(locationId, startsAt)` while allowing multiple future explicit hosted `Event`s at the same slot.
5. **Server-managed implicit `Event` lifecycle via `Events` service:**
   - Effect propagates the active transaction across services that share `Database`. `Visits` delegates Event creation, move target resolution and cleanup to `Events` inside that transaction. `Users.remove` calls `Events.cleanupEmptyImplicit` after deletion. `Guests.archive` calls `Visits.removeGuestFromFuture`.
   - No `joined.ts` file: `EventWithVisits` lives in `modules/visits/contract/schema.ts` (avoiding circular imports since `visits` already depends on `events`, `users`, and `guests`).

---

### Contract Files (`contract/`)

#### `packages/core/src/modules/events/contract/variants/implicit.ts`

```ts
import { Schema } from "effect";

export type ImplicitEventDetails = typeof ImplicitEventDetails.Type;
export const ImplicitEventDetails = Schema.TaggedStruct("implicit", {});
```

#### `packages/core/src/modules/events/contract/schema.ts`

```ts
import { Schema } from "effect";

import {
  hasMatchingDetailsTag,
  TaggedUnion,
} from "../../../lib/effect/index.js";
import { Id } from "../../../lib/id/service.js";
import { HalfHourUtcFromString } from "../../../lib/schema.js";
import { LocationId } from "../../locations/contract/schema.js";
import { ImplicitEventDetails } from "./variants/implicit.js";

export type EventId = typeof EventId.Type;
export const EventId = Id.SchemaBranded("EventId");

export type EventDetails = typeof EventDetails.Type;
export const EventDetails = TaggedUnion([ImplicitEventDetails]);

export type EventTag = typeof EventTag.Type;
export const EventTag = Schema.Literals(EventDetails.tags);

const eventFields = {
  id: EventId,
  _tag: EventTag,
  locationId: LocationId,
  startsAt: HalfHourUtcFromString,
  details: EventDetails,
};

export type Event = typeof Event.Type;
export const Event = Schema.Struct({
  ...eventFields,
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
}).check(hasMatchingDetailsTag);

export type EventInsert = typeof EventInsert.Type;
export const EventInsert = Schema.Struct(eventFields).check(
  hasMatchingDetailsTag,
);
```

#### `packages/core/src/modules/events/contract/errors.ts`

```ts
import { Schema } from "effect";

import { EventId } from "./schema.js";

export class EventNotFound extends Schema.TaggedError<EventNotFound>()(
  "EventNotFound",
  { eventId: EventId },
) {}
```

#### `packages/core/src/modules/events/contract/service.ts`

```ts
import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { HalfHourUtc } from "../../../lib/schema.js";
import type { LocationNotFound } from "../../locations/contract/errors.js";
import type { LocationId } from "../../locations/contract/schema.js";
import type { EventNotFound } from "./errors.js";
import type { Event, EventId } from "./schema.js";

export class Events extends Context.Service<
  Events,
  {
    readonly get: (
      eventId: EventId,
    ) => Effect.Effect<
      Event,
      EventNotFound | DatabaseError | Schema.SchemaError
    >;
    readonly getOrCreateImplicit: (
      locationId: LocationId,
      startsAt: HalfHourUtc,
    ) => Effect.Effect<
      Event,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    /** Resolves the destination inside the Visit's rescheduling transaction. */
    readonly getOrCreateMoveTarget: (
      from: EventId,
      to: Pick<Event, "locationId" | "startsAt">,
    ) => Effect.Effect<
      Event,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    readonly cleanupEmptyImplicit: (
      eventIds: readonly EventId[],
    ) => Effect.Effect<void, DatabaseError>;
  }
>()("@pawtiful/core/Events") {}
```

#### `packages/core/src/modules/events/contract/sql.ts` (Pure DDL)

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
    // Hot path: GET /locations/:id/events?day=...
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
    // Enforces :00 and :30 (0 seconds/subseconds) in UTC
    check(
      "events_starts_at_half_hour_chk",
      sql`EXTRACT(SECOND FROM (${table.startsAt} AT TIME ZONE 'UTC')) = 0
          AND EXTRACT(MINUTE FROM (${table.startsAt} AT TIME ZONE 'UTC'))::int % 30 = 0`,
    ),
  ],
);
```

---

### Implementation Notes (`impl/`)

- **`impl/row.ts`**:
  - `fromRow(row)` decodes via `Schema.decodeEffect(Event)` (validating `details` JSONB, `hasMatchingDetailsTag`, and `HalfHourUtc`).
  - `toInsert(input)` encodes via `Schema.encodeEffect(EventInsert)` and converts `startsAt` to `new Date(encoded.startsAt)`.
- **`impl/layer.ts`**:
  - `get`: single PK lookup → `EventNotFound` if missing.
  - `getOrCreateImplicit` and `getOrCreateMoveTarget` first try `INSERT ... ON CONFLICT DO NOTHING RETURNING`. Both retry if cleanup deletes the destination before the lookup.
  - On conflict, `getOrCreateImplicit` takes a shared lock on the existing Event. `getOrCreateMoveTarget` locks the source and destination together in Event ID order with `FOR UPDATE`. It rolls back its savepoint before retrying to release any source lock.
  - `cleanupEmptyImplicit` locks the candidate implicit Events in ID order with `FOR UPDATE`. A separate statement in the same transaction deletes only Events with no remaining Visits, so it sees Visits committed while waiting for the locks.

---

### Drizzle Relations Contribution (`lib/database/definitions/relations.ts`)

```ts
eventsTable: {
  location: d.one.locationsTable({ from: d.eventsTable.locationId, to: d.locationsTable.id }),
  visits: d.many.visitsTable({ from: d.eventsTable.id, to: d.visitsTable.eventId }),
},
```

---

## Visit

Implementation spec for `packages/core/src/modules/visits/`. Read [patterns.md](#shared-module-patterns) first for shared conventions.

---

### Locked-In Decisions

1. **ID format:** `VisitId` uses UUIDv4 (`Id`).
2. **Guest cardinality & ownership:**
   - **1–10** unique active `Guest`s per `Visit` (`MAX_GUESTS_PER_VISIT = 10`, matching `MAX_ACTIVE_GUESTS_PER_USER = 10`).
   - Normalized join table `visit_guests (visit_id, guest_id, user_id)` with **composite FKs** `(visit_id, user_id) -> visits(id, user_id)` (`onDelete: "cascade"`) and `(guest_id, user_id) -> guests(id, user_id)` (`onDelete: "restrict"`), enforcing guest ownership at the PostgreSQL level.
   - A direct cascade from Users to `visit_guests` removes links before the Guest ownership restriction is checked. Direct deletion of a referenced Guest remains blocked.
   - Reverse index `visit_guests_guest_id_idx` supports fast lookup during `Guests.archive`.
3. **Uniqueness:** `uniqueIndex("visits_event_id_user_id_uidx").on(table.eventId, table.userId)` enforces at most **one `Visit` per `(eventId, userId)`** (`VisitAlreadyExists`).
4. **Current/past slot policy (`VisitAlreadyPassed`):**
   - Scheduling/joining/rescheduling allows the **currently active 30-minute slot** (`startsAt >= floor30m(now)`, e.g. checking in at 5:07 PM for 5:00 PM), rejecting earlier slots with `VisitAlreadyPassed`.
   - Editing (`updateGuests`, `reschedule`) or canceling (`cancel`) a visit whose `Event.startsAt < floor30m(now)` fails with `VisitAlreadyPassed`.
5. **Cancellation (`cancel`):** Hard delete on `visits` (cascades to `visit_guests`), followed by `Events.cleanupEmptyImplicit([eventId])` inside the same transaction. Hard deleting lets a user cleanly re-schedule the same slot without colliding with `visits_event_id_user_id_uidx`.
6. **Implicit `Event` delegation:** `Visits.schedule` calls `Events.getOrCreateImplicit`. `Visits.reschedule` calls `Events.getOrCreateMoveTarget` with the current Event ID and the requested slot. Moves and cancellations call `Events.cleanupEmptyImplicit` in the same transaction as the Visit write.
7. **Hydrated schedule read model (`EventWithVisits`):** Colocated in `visits/contract/schema.ts` (downstream of `events`, `users`, and `guests`—avoiding circular imports and extra files like `joined.ts`/`schedule.ts`). `Locations.getWithSchedule` loads it in **1 single SQL query** via Drizzle relational `with`.
8. **Error naming & method naming:**
   - Uniform `<Entity><Condition>` errors: `VisitNotFound` (404, including wrong-owner access), `VisitAlreadyExists`, `VisitGuestsInvalid`, `VisitAlreadyPassed`.
   - Drop `ForUser` suffix: `Visits.listUpcoming(userId)`.

---

### Contract Files (`contract/`)

#### `packages/core/src/modules/visits/contract/schema.ts`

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

/** Hydrated park schedule entry returned by Locations.getWithSchedule (single SQL query). */
export type EventWithVisits = typeof EventWithVisits.Type;
export const EventWithVisits = Schema.Struct({
  ...Event.fields,
  visits: Schema.Array(VisitAttendee),
}).check(hasMatchingDetailsTag);
```

#### `packages/core/src/modules/visits/contract/errors.ts`

```ts
import { Schema } from "effect";

import { HalfHourUtcFromString } from "../../../lib/schema.js";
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
  { startsAt: HalfHourUtcFromString },
) {}
```

#### `packages/core/src/modules/visits/contract/service.ts`

```ts
import { Context, type Effect, type Schema } from "effect";

import type {
  DatabaseReadError,
  DatabaseTransactionError,
  DatabaseWriteError,
} from "../../../lib/database/errors.js";
import type { HalfHourUtc } from "../../../lib/schema.js";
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
import type { Visit, VisitGuestIds, VisitId, VisitWithEvent } from "./schema.js";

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
      readonly VisitWithEvent[],
      DatabaseReadError | Schema.SchemaError
    >;
    /** Schedules a Visit at (locationId, startsAt), atomically finding/creating the implicit Event via Events.getOrCreateImplicit. */
    readonly schedule: (
      userId: UserId,
      input: {
        readonly locationId: LocationId;
        readonly startsAt: HalfHourUtc;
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
        readonly startsAt: HalfHourUtc;
      },
    ) => Effect.Effect<
      Visit,
      | VisitNotFound
      | VisitGuestsInvalid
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
      | Schema.SchemaError
    >;
  }
>()("@pawtiful/core/Visits") {}
```

#### `packages/core/src/modules/visits/contract/sql.ts` (Pure DDL)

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
    userId: text()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.visitId, table.guestId] }),
    index("visit_guests_user_id_idx").on(table.userId),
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

### Implementation Notes (`impl/`)

- **`impl/row.ts`**: `fromRow(visitRow, guestRows)` assembles `guestIds` and decodes via `Schema.decodeEffect(Visit)`.
- **`impl/layer.ts`**:
  - Helper `floorToHalfHour(now)` computes the start of the current 30-minute slot (`Math.floor(millis / 1_800_000) * 1_800_000`) for `VisitAlreadyPassed` checks.
  - Helper `assertActiveOwnedGuests(userId, guestIds)` verifies every ID exists in `guestsTable` with `userId` and `archivedAt IS NULL`, failing with `VisitGuestsInvalid` (carrying the offending IDs) otherwise.
  - `listUpcoming` returns each Visit with its Event and the Event’s Location, soonest first.
  - Every Visit write locks the User first in its transaction. Guest archive and User removal take the same lock, so concurrent writes see the latest Guest membership and Visit assignments.
  - `schedule` checks the slot and Guests, finds or creates the implicit Event and inserts the Visit and Guest links together. A second Visit by the same User to that Event fails with `VisitAlreadyExists`.
  - `joinEvent` checks the Event and Guests. If the Event disappears before insertion, the foreign key violation becomes `EventNotFound`.
  - `updateGuests` checks ownership and editability before validating the replacement Guests and replacing the links.
  - `reschedule` checks ownership, both slots and every retained Guest before getting the destination with the source Event ID. It moves the Visit and cleans up the old Event in the same transaction.
  - `cancel` checks ownership and editability, deletes the Visit and cleans up the Event.

#### Visit concurrency tests

CI runs these tests on PostgreSQL 16. To run them locally, point `PAWTIFUL_TEST_POSTGRES_URL` at a local test database where the role can create schemas. Each test creates and drops its own schema. Without the variable, the PostgreSQL suite skips and the PGlite suite still runs.

```sh
PAWTIFUL_TEST_POSTGRES_URL=postgresql://localhost/pawtiful_test pnpm exec vitest run packages/core/src/modules/visits
```

---

### Drizzle Relations Contribution (`lib/database/definitions/relations.ts`)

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
