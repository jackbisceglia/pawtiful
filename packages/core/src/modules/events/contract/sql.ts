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
  (table) => {
    const indexScheduleByLocation = index(
      "events_location_id_starts_at_idx",
    ).on(table.locationId, table.startsAt);

    const indexOneImplicitEventPerSlot = uniqueIndex(
      "events_implicit_location_starts_at_uidx",
    )
      .on(table.locationId, table.startsAt)
      .where(sql`${table._tag} = 'implicit'`);

    const checkTagMatchesDetails = check(
      "events_tag_matches_details_chk",
      sql`${table._tag} IS NOT DISTINCT FROM ${table.details}->>'_tag'`,
    );

    const checkHalfHourStart = check(
      "events_starts_at_half_hour_chk",
      sql`EXTRACT(EPOCH FROM ${table.startsAt}) % 1800 = 0`,
    );

    return [
      indexScheduleByLocation,
      indexOneImplicitEventPerSlot,
      checkTagMatchesDetails,
      checkHalfHourStart,
    ];
  },
);

export type EventRow = typeof eventsTable.$inferSelect;
export type EventInsertRow = typeof eventsTable.$inferInsert;
