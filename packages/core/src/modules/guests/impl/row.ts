import { Schema } from "effect";

import { Guest, GuestInsert } from "../contract/schema.js";
import type { guestsTable } from "../contract/sql.js";

const decodeGuest = Schema.decodeEffect(Guest);
export const toInsert = Schema.encodeEffect(GuestInsert);

export const fromRow = (row: typeof guestsTable.$inferSelect) =>
  decodeGuest({
    ...row,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
