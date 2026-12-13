import { Effect, Schema } from "effect";

import { Location, LocationInsert } from "../contract/schema.js";
import type { LocationRow } from "../contract/sql.js";

export const toInsert = Schema.encodeEffect(LocationInsert);

export const fromRow = (row: LocationRow) =>
  Schema.decodeEffect(Location)({
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });

export const fromRows = (rows: readonly LocationRow[]) =>
  Effect.forEach(rows, fromRow);
