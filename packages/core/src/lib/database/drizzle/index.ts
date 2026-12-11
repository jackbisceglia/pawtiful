import { pgTableCreator, timestamp } from "drizzle-orm/pg-core";

export const postgresTable = pgTableCreator((name) => name, "snake_case");

/** `created_at` / `updated_at` columns shared by every entity table. */
export const timestamps = {
  createdAt: timestamp({ withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp({ withTimezone: true, mode: "date" })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};
