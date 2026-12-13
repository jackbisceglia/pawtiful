import { Effect, Schema } from "effect";

import { Visit } from "../contract/schema.js";
import type { VisitRow, VisitWithGuestsRow } from "../contract/sql.js";

export const fromRow = (row: VisitRow, guestIds: readonly string[]) =>
  Schema.decodeEffect(Visit)({
    id: row.id,
    eventId: row.eventId,
    userId: row.userId,
    guestIds,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });

export const fromRowWithGuests = (row: VisitWithGuestsRow) =>
  fromRow(
    row,
    row.guests.map((guest) => guest.id),
  );

export const fromRowsWithGuests = (rows: readonly VisitWithGuestsRow[]) =>
  Effect.forEach(rows, fromRowWithGuests);
