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
    // At most one Visit per (eventId, userId).
    uniqueIndex("visits_event_id_user_id_uidx").on(table.eventId, table.userId),
    index("visits_user_id_idx").on(table.userId),
    // Target of the composite ownership FK from visit_guests.
    uniqueIndex("visits_id_user_id_uidx").on(table.id, table.userId),
  ],
);

/**
 * A Visit's Guests. Both composite FKs carry `user_id`, so PostgreSQL rejects
 * a Guest owned by anyone but the Visit's User.
 */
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
