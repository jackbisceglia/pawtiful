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
    index("guests_user_id_active_idx")
      .on(table.userId)
      .where(sql`${table.archivedAt} IS NULL`),
    uniqueIndex("guests_id_user_id_uidx").on(table.id, table.userId),
    index("guests_user_id_idx").on(table.userId),
  ],
);

export type GuestRow = typeof guestsTable.$inferSelect;
export type GuestInsertRow = typeof guestsTable.$inferInsert;
