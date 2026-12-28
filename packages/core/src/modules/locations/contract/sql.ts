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

export type LocationRow = typeof locationsTable.$inferSelect;
export type LocationInsertRow = typeof locationsTable.$inferInsert;
