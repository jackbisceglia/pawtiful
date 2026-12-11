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
    // Better Auth's native `name` / `image` columns; impl/row.ts maps them to
    // `User.displayName` / `User.photo`.
    name: text().notNull(),
    image: text(),
    archivedAt: timestamp({ withTimezone: true, mode: "date" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("users_email_idx").on(table.email),
    check(
      "users_email_lowercase_chk",
      sql`${table.email} = lower(${table.email})`,
    ),
  ],
);
