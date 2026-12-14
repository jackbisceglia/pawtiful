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
import { eventsTable, type EventRow } from "../../events/contract/sql.js";
import { guestsTable, type GuestRow } from "../../guests/contract/sql.js";
import { usersTable, type UserRow } from "../../users/contract/sql.js";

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
    uniqueIndex("visits_event_id_user_id_uidx").on(table.eventId, table.userId),
    index("visits_user_id_idx").on(table.userId),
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

export type VisitRow = typeof visitsTable.$inferSelect;
export type VisitInsertRow = typeof visitsTable.$inferInsert;

export type VisitGuestInsertRow = typeof visitGuestsTable.$inferInsert;

export type VisitWithGuestsRow = VisitRow & {
  readonly guests: readonly Pick<GuestRow, "id">[];
};

export type VisitAttendeeRow = Pick<VisitRow, "id" | "createdAt"> & {
  readonly user: Pick<UserRow, "id" | "name" | "image">;
  readonly guests: readonly Pick<GuestRow, "id" | "name" | "photo">[];
};

export type EventWithVisitsRow = EventRow & {
  readonly visits: readonly VisitAttendeeRow[];
};
