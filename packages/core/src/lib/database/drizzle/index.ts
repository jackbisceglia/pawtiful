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
