import { Effect, Schema } from "effect";

import { Guest, GuestInsert } from "../contract/schema.js";
import type { GuestRow } from "../contract/sql.js";

export const toInsert = Schema.encodeEffect(GuestInsert);

export const fromRow = (row: GuestRow) =>
  Schema.decodeEffect(Guest)({
    ...row,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });

export const fromRows = (rows: readonly GuestRow[]) =>
  Effect.forEach(rows, fromRow);
