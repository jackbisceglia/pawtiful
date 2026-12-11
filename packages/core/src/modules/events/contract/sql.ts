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
    // Hot path: a Location's schedule for a time window.
    index("events_location_id_starts_at_idx").on(
      table.locationId,
      table.startsAt,
    ),
    // At most one implicit Event per slot; explicit Events may share a slot.
    uniqueIndex("events_implicit_location_starts_at_uidx")
      .on(table.locationId, table.startsAt)
      .where(sql`${table._tag} = 'implicit'`),
    check(
      "events_tag_matches_details_chk",
      sql`${table._tag} = ${table.details}->>'_tag'`,
    ),
    // :00, :15, :30 or :45 with zero seconds/subseconds.
    check(
      "events_starts_at_quarter_hour_chk",
      sql`EXTRACT(EPOCH FROM ${table.startsAt}) % 900 = 0`,
    ),
  ],
);
