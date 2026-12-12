import { Schema } from "effect";
import type * as Effect from "effect/Effect";

import { Guest, GuestInsert } from "../contract/schema.js";
import type { guestsTable } from "../contract/sql.js";

const decodeGuest = Schema.decodeEffect(Guest);
const encodeGuestInsert = Schema.encodeEffect(GuestInsert);

/** Decodes a `guests` row into a `Guest`. */
export const fromRow = (row: typeof guestsTable.$inferSelect) => {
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

/** Encodes a `GuestInsert`; its encoded shape is the `guests` insert. */
export const toInsert = (
  input: GuestInsert,
): Effect.Effect<typeof guestsTable.$inferInsert, Schema.SchemaError> =>
  encodeGuestInsert(input);
