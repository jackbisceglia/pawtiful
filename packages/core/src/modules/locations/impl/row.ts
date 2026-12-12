import { Schema } from "effect";

import { Location, LocationInsert } from "../contract/schema.js";
import type { locationsTable } from "../contract/sql.js";

const decodeLocation = Schema.decodeEffect(Location);
export const toInsert = Schema.encodeEffect(LocationInsert);

export const fromRow = (row: typeof locationsTable.$inferSelect) =>
  decodeLocation({
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
