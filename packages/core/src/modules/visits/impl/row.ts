import { Schema } from "effect";

import { Visit } from "../contract/schema.js";
import type { visitsTable } from "../contract/sql.js";

const decodeVisit = Schema.decodeEffect(Visit);

/** Decodes a `visits` row plus its `visit_guests` IDs into a `Visit`. */
export const fromRow = (
  row: typeof visitsTable.$inferSelect,
  guestIds: readonly string[],
) => {
  const encoded: typeof Visit.Encoded = {
    id: row.id,
    eventId: row.eventId,
    userId: row.userId,
    guestIds,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };

  return decodeVisit(encoded);
};
