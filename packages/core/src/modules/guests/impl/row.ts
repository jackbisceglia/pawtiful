import { Effect, Schema } from "effect";

import { Guest, GuestInsert } from "../contract/schema.js";
import type { guestsTable } from "../contract/sql.js";

export const toInsert = Schema.encodeEffect(GuestInsert);

export const fromRow = (row: typeof guestsTable.$inferSelect) =>
  Schema.decodeEffect(Guest)({
    ...row,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });

export const fromRows = (rows: readonly (typeof guestsTable.$inferSelect)[]) =>
  Effect.forEach(rows, fromRow);
