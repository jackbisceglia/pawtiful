import { Effect, Schema } from "effect";

import type { guestsTable } from "../../guests/contract/sql.js";
import { Visit } from "../contract/schema.js";
import type { visitsTable } from "../contract/sql.js";

type VisitRow = typeof visitsTable.$inferSelect;

export const fromRow = (row: VisitRow, guestIds: readonly string[]) =>
  Schema.decodeEffect(Visit)({
    id: row.id,
    eventId: row.eventId,
    userId: row.userId,
    guestIds,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });

type VisitWithGuestsRow = VisitRow & {
  readonly guests: readonly Pick<typeof guestsTable.$inferSelect, "id">[];
};

export const fromRowWithGuests = (row: VisitWithGuestsRow) =>
  fromRow(
    row,
    row.guests.map((guest) => guest.id),
  );

export const fromRowsWithGuests = (rows: readonly VisitWithGuestsRow[]) =>
  Effect.forEach(rows, fromRowWithGuests);
