import { Effect, Schema } from "effect";

import { Location, LocationInsert } from "../contract/schema.js";
import type { locationsTable } from "../contract/sql.js";

export const toInsert = Schema.encodeEffect(LocationInsert);

export const fromRow = (row: typeof locationsTable.$inferSelect) =>
  Schema.decodeEffect(Location)({
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });

export const fromRows = (
  rows: readonly (typeof locationsTable.$inferSelect)[],
) => Effect.forEach(rows, fromRow);
