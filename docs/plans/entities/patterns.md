# `@pawtiful/core` Entity & Module Patterns

Shared architecture and coding conventions for every entity implementation thread in `@pawtiful/core`. See also [ADR 0001](../../adr/0001-generic-domain-entities.md), [ADR 0002](../../adr/0002-discriminated-union-events.md), [ADR 0003](../../adr/0003-module-contract-impl-layout.md), and [GLOSSARY.md](../../GLOSSARY.md).

---

## 1. Module Folder Structure (`contract/` + optional `impl/`)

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

### Rules
- **Contract-only modules:** Modules whose runtime lives outside `@pawtiful/core` (such as `modules/api/contract/` and `modules/auth/contract/`) omit `impl/`—their runtime implementations live in `packages/api/src/`.
- **Strict `impl/` privacy:** Nothing outside a module may import from another module's `impl/` (except top-level app/worker/test Layer composition). Sibling `impl/layer.ts` files import other modules' `contract/service.ts` (or `contract/sql.ts` when sharing a DB transaction).
- **No barrel `contract/index.ts` re-exporting `sql.ts`:** Always import `.../contract/schema.js` vs `.../contract/sql.js` directly so browser bundles (`packages/web`) never pull in `drizzle-orm`.

---

## 2. Type-before-Data & Lint Enforcement (`oxlint` `jsPlugins`)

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

## 3. Effect Schema ↔ Drizzle Boundary (`impl/row.ts`)

We decouple domain Effect schemas (`contract/schema.ts`) from Drizzle tables (`contract/sql.ts`) and bridge them in `impl/row.ts` with **validated** codecs—no `drizzle-orm/effect-schema` `createSelectSchema` / `TableSchemasMatch` boilerplate, and no blind `.$type<>()` trust on reads:

- **Domain schemas (`contract/schema.ts`)** use JSON-native `Schema.DateTimeUtcFromString`, making them directly reusable across services, `modules/api/contract/`, and `packages/web`.
- **Table DDL (`contract/sql.ts`)** exports pure Drizzle `*Table` definitions only.
- **`impl/row.ts`**:
  - `fromRow(row: typeof table.$inferSelect)` passes a strictly typed `Entity["Encoded"]` object into `Schema.decodeEffect(Entity)`:
    - Compile-time drift detection on **both** ends (Drizzle table columns on input; `Entity["Encoded"]` keys/types on output).
    - Full runtime validation on every SQL read (branded IDs, string checks, JSONB unions).
  - `toInsert(input: EntityInsert)` encodes via `Schema.encodeEffect(EntityInsert)` into `typeof table.$inferInsert` (using `exactOptional` from `packages/core/src/lib/utils.ts` for optional columns under `exactOptionalPropertyTypes: true`).

---

## 4. ID Strategy

| Primitive | Format | Validation | Used By |
| --- | --- | --- | --- |
| `Id` (`lib/id/service.ts`) | UUIDv4 (36 chars) | `Schema.isUUID()` | `UserId`, `GuestId`, `EventId`, `VisitId`, Better Auth tables |
| `DisplayId` (`lib/display-id/service.ts`) | NanoID (12 chars, `[A-Za-z0-9_-]{12}`) | `Schema.isPattern(/^[A-Za-z0-9_-]{12}$/)` | `LocationId` (public park URLs & QR codes) |

- All PK/FK columns use `text()` in PostgreSQL.
- Seeded `Location`s (starting with Griggs Park) use committed, deterministic 12-char `DisplayId` constants with `onConflictDoNothing()`. Runtime inserts retry up to 3× on PK `UniqueViolation`.
- *(Implementation note: update `DISPLAY_ID_LENGTH` from `21` → `12` and `DISPLAY_ID_PATTERN` in `packages/core/src/lib/display-id/service.ts` + `packages/core/src/lib/__tests__/id.test.ts`.)*

---

## 5. Shared Persistence & Schema Primitives

### Drizzle helpers (`packages/core/src/lib/database/drizzle/index.ts`)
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

### Shared value objects (`packages/core/src/lib/schema.ts`)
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

export const isQuarterHourBoundary = Schema.makeFilter(
  (dt: DateTime.Utc) =>
    DateTime.toEpochMillis(dt) % (15 * 60 * 1000) === 0 ||
    "Timestamp must fall on a 15-minute boundary (:00, :15, :30, :45)",
);

export type QuarterHourUtc = typeof QuarterHourUtcFromString.Type;
export const QuarterHourUtcFromString = Schema.DateTimeUtcFromString.check(
  isQuarterHourBoundary,
);
```

### Schema & Error Naming Conventions
- **Generic CRUD vs. handler-specific schemas:** Core entity schemas, `Public*` projections, and generic CRUD input/insert schemas (`User`, `PublicUser`, `UserInsert`, `UpdateUserInput`, etc.) live in `modules/<entity>/contract/schema.ts`. Endpoint/handler-specific request & response DTOs live in `modules/api/contract/`.
- **Error naming (`<Entity><Condition>`):** Domain errors in `contract/errors.ts` always start with the canonical entity name and omit the `Error` suffix (`UserNotFound`, `UserAlreadyExists`, `UserArchived`, `GuestNotFound`, `GuestArchived`, `GuestLimitReached`, `LocationNotFound`, `EventNotFound`, `VisitNotFound`, `VisitAlreadyExists`, `VisitGuestsInvalid`, `VisitAlreadyPassed`). Infrastructure errors keep the `Error` suffix (`DatabaseReadError`, `AuthRequestError`).
- **Service method naming:** Keep method names concise—avoid redundant entity/user suffixes like `ForUser` (`Guests.listActive(userId)`, `Guests.listArchived(userId)`, `Visits.listUpcoming(userId)`).
- **Soft deletes (`archivedAt`):** `User` and `Guest` use nullable `archivedAt: timestamp({ withTimezone: true, mode: "date" })` (`null` = active) rather than hard deletes or boolean flags, preserving historical `Visit` records while pruning future `Visit`s and any emptied implicit `Event`s inside a single DB transaction.
- **Idempotent archiving:** Archiving an already-archived entity returns it unchanged (preserving original `archivedAt`); updating an archived entity fails with `<Entity>Archived`.
- **Private resource ownership:** Attempting to mutate another user's private resource returns `<Entity>NotFound` (404) rather than `*Forbidden` (403), avoiding ID enumeration.

- **Cross-service transactions:** `drizzle-orm/effect-postgres`'s `db.transaction(...)` uses `@effect/sql`'s `client.withTransaction(...)`, which automatically propagates the active transaction via Effect Fiber context to any service sharing `Database`. Services can therefore call sibling services (e.g., `Events.ensureImplicit`, `Events.cleanupEmptyImplicit`) inside a transaction without duplicating table SQL.

### Database Registry (`packages/core/src/lib/database/definitions/`)
- `schema.ts`: re-exports every `*Table` from `modules/*/contract/sql.ts`.
- `relations.ts`: Drizzle v1 `defineRelations(schema, (d) => ({ ... }))`.
