# Entity Spec: `Location`

Implementation spec for `packages/core/src/modules/locations/`. Read [patterns.md](./patterns.md) first for shared conventions.

---

## Locked-In Decisions

1. **ID format:** `LocationId` uses **12-char `DisplayId`** (NanoID `[A-Za-z0-9_-]{12}`, 72 bits entropy — compact for park QR codes & URLs). Seeded parks (starting with **Griggs Park**) use committed hardcoded 12-char constants (`upsert` / `onConflictDoUpdate`). Any future runtime creation retries up to 3× on PK `UniqueViolation`.
   - *(Requires updating `DISPLAY_ID_LENGTH` from `21` → `12` in `packages/core/src/lib/display-id/service.ts` and `packages/core/src/lib/__tests__/id.test.ts`.)*
2. **Flat address columns:** `address` (nullable street/display address for parks without a street number), `city`, `region` (e.g. `"MA"`), `zip` (e.g. `"02446"`, string to preserve leading zeros), and `country` (ISO 3166-1 alpha-2, e.g. `"US"`). Flat columns avoid an extra table or JSONB column while supporting direct indexing on `zip` and `(city, region)`.
3. **Coordinates & timezone:** `latitude` / `longitude` stored as `doublePrecision` with DB range `CHECK` constraints (`[-90, 90]` / `[-180, 180]`), plus IANA `timezone` (e.g. `"America/New_York"`) so park-local day queries and displayed times always reflect the park's local time regardless of viewer timezone.
4. **Service methods:** `get`, `list`, and `upsert` (used by seed scripts and future admin tooling).
5. **Deferred post-MVP:** `characteristics` and admin timed notes stay out of MVP per `docs/plan.md` §7.

---

## Contract Files (`contract/`)

### `packages/core/src/modules/locations/contract/schema.ts`

```ts
import { Schema } from "effect";

import { DisplayId } from "../../../lib/display-id/service.js";

export type LocationId = typeof LocationId.Type;
export const LocationId = DisplayId.SchemaBranded("LocationId");

export type LocationTitle = typeof LocationTitle.Type;
export const LocationTitle = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(120),
).pipe(Schema.brand("LocationTitle"));

export type ZipCode = typeof ZipCode.Type;
export const ZipCode = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(20),
).pipe(Schema.brand("ZipCode"));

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

export type Location = typeof Location.Type;
export const Location = Schema.Struct({
  id: LocationId,
  title: LocationTitle,
  address: Schema.NullOr(
    Schema.String.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(160),
    ),
  ),
  city: Schema.String.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(100),
  ),
  region: Schema.String.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(100),
  ),
  zip: ZipCode,
  country: CountryCode,
  latitude: Latitude,
  longitude: Longitude,
  timezone: Schema.TimeZoneNamedFromString,
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

export type LocationInsert = typeof LocationInsert.Type;
export const LocationInsert = Schema.Struct({
  id: LocationId,
  title: LocationTitle,
  address: Schema.NullOr(
    Schema.String.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(160),
    ),
  ),
  city: Schema.String.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(100),
  ),
  region: Schema.String.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(100),
  ),
  zip: ZipCode,
  country: CountryCode,
  latitude: Latitude,
  longitude: Longitude,
  timezone: Schema.TimeZoneNamedFromString,
});
```

### `packages/core/src/modules/locations/contract/errors.ts`

```ts
import { Schema } from "effect";

import { LocationId } from "./schema.js";

export class LocationNotFound extends Schema.TaggedError<LocationNotFound>()(
  "LocationNotFound",
  { locationId: LocationId },
) {}
```

### `packages/core/src/modules/locations/contract/service.ts`

```ts
import { Context, type Effect, type Schema } from "effect";

import type {
  DatabaseReadError,
  DatabaseWriteError,
} from "../../../lib/database/errors.js";
import type { LocationNotFound } from "./errors.js";
import type { Location, LocationId, LocationInsert } from "./schema.js";

export class Locations extends Context.Service<
  Locations,
  {
    readonly get: (
      locationId: LocationId,
    ) => Effect.Effect<
      Location,
      LocationNotFound | DatabaseReadError | Schema.SchemaError
    >;
    readonly list: () => Effect.Effect<
      readonly Location[],
      DatabaseReadError | Schema.SchemaError
    >;
    readonly upsert: (
      input: LocationInsert,
    ) => Effect.Effect<Location, DatabaseWriteError | Schema.SchemaError>;
  }
>()("@pawtiful/core/Locations") {}
```

### `packages/core/src/modules/locations/contract/sql.ts` (Pure DDL)

```ts
import { sql } from "drizzle-orm";
import { check, doublePrecision, index, text } from "drizzle-orm/pg-core";

import {
  postgresTable,
  timestamps,
} from "../../../lib/database/drizzle/index.js";

export const locationsTable = postgresTable(
  "locations",
  {
    id: text().primaryKey(), // 12-char DisplayId (NanoID)
    title: text().notNull(),
    address: text(), // nullable for parks without a street number
    city: text().notNull(),
    region: text().notNull(),
    zip: text().notNull(),
    country: text().notNull(),
    latitude: doublePrecision().notNull(),
    longitude: doublePrecision().notNull(),
    timezone: text().notNull(), // IANA zone, e.g. "America/New_York"
    ...timestamps,
  },
  (table) => [
    index("locations_zip_idx").on(table.zip),
    index("locations_city_region_idx").on(table.city, table.region),
    check("locations_latitude_chk", sql`${table.latitude} >= -90 AND ${table.latitude} <= 90`),
    check("locations_longitude_chk", sql`${table.longitude} >= -180 AND ${table.longitude} <= 180`),
  ],
);
```

---

## Implementation Notes (`impl/`)

- **`impl/row.ts`**: `fromRow(row)` decodes via `Schema.decodeEffect(Location)`; `toInsert(input)` encodes via `Schema.encodeEffect(LocationInsert)`.
- **`impl/layer.ts`**: Implements `LocationsLayer` (`get` returning `LocationNotFound` if missing, `list` ordered by `title asc`, `upsert` using `onConflictDoUpdate` on `locationsTable.id` for idempotent park seeding).

---

## Drizzle Relations Contribution (`lib/database/definitions/relations.ts`)

```ts
locationsTable: {
  events: d.many.eventsTable({ from: d.locationsTable.id, to: d.eventsTable.locationId }),
},
```
