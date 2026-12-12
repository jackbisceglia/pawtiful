import { Schema } from "effect";
import type * as Effect from "effect/Effect";

import { Guest, GuestInsert } from "../contract/schema.js";
import { guestsTable } from "../contract/sql.js";

type GuestRow = typeof guestsTable.$inferSelect;

const decodeGuest = Schema.decodeEffect(Guest);
const encodeGuestInsert = Schema.encodeEffect(GuestInsert);

/**
 * Maps a `guests` row onto the domain `Guest`, validating every column.
 *
 * Timestamps are carried as ISO-8601 strings so the decoded value is
 * JSON-native, matching the domain schema.
 */
export const fromRow = (
  row: GuestRow,
): Effect.Effect<Guest, Schema.SchemaError> => {
  const encoded: typeof Guest.Encoded = {
    id: row.id,
    userId: row.userId,
    name: row.name,
    photo: row.photo,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };

  return decodeGuest(encoded);
};

/** Maps a domain `GuestInsert` onto a `guests` insert, validating every field. */
export const toInsert = (
  input: GuestInsert,
): Effect.Effect<typeof guestsTable.$inferInsert, Schema.SchemaError> =>
  encodeGuestInsert(input);
