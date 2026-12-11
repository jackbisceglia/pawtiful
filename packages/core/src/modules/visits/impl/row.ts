import { Schema } from "effect";

import { Visit } from "../contract/schema.js";
import { visitsTable } from "../contract/sql.js";

/**
 * Maps a `visits` row plus its `visit_guests` ids to the validated `Visit`
 * domain schema. SQL text columns are branded by the decoder, not by Drizzle.
 */
export const fromRow = (
  visitRow: typeof visitsTable.$inferSelect,
  guestIds: readonly string[],
) => {
  const encoded: typeof Visit.Encoded = {
    id: visitRow.id,
    eventId: visitRow.eventId,
    userId: visitRow.userId,
    guestIds,
    createdAt: visitRow.createdAt.toISOString(),
    updatedAt: visitRow.updatedAt.toISOString(),
  };

  return Schema.decodeEffect(Visit)(encoded);
};
