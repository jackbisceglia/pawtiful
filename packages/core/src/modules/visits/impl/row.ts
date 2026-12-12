import { Schema } from "effect";

import { Visit } from "../contract/schema.js";
import type { visitsTable } from "../contract/sql.js";

const decodeVisit = Schema.decodeEffect(Visit);

type VisitRow = typeof visitsTable.$inferSelect;

export const fromRow = (row: VisitRow, guestIds: readonly string[]) =>
  decodeVisit({
    id: row.id,
    eventId: row.eventId,
    userId: row.userId,
    guestIds,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });

export const fromRowWithGuests = (
  row: VisitRow & { readonly guests: readonly { readonly id: string }[] },
) =>
  fromRow(
    row,
    row.guests.map((guest) => guest.id),
  );
