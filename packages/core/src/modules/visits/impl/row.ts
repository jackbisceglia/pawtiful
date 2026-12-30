import { Effect, Schema } from "effect";

import type { EventRow } from "../../events/contract/sql.js";
import type { LocationRow } from "../../locations/contract/sql.js";
import { Visit, VisitWithEvent } from "../contract/schema.js";
import type { VisitAttendeeRow, VisitRow, VisitWithGuestsRow } from "../contract/sql.js";

const toEncoded = (row: VisitRow, guestIds: readonly string[]) => ({
  id: row.id,
  eventId: row.eventId,
  userId: row.userId,
  guestIds,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export const fromRow = (row: VisitRow, guestIds: readonly string[]) =>
  Schema.decodeEffect(Visit)(toEncoded(row, guestIds));

export const fromRowWithGuests = (row: VisitWithGuestsRow) =>
  fromRow(
    row,
    row.guests.map((guest) => guest.id),
  );

type VisitWithEventRow = VisitRow & {
  readonly guests: VisitAttendeeRow["guests"];
  readonly event: EventRow & {
    readonly location: LocationRow;
    readonly visits: readonly Pick<VisitAttendeeRow, "guests">[];
  };
};

const fromRowWithEvent = (row: VisitWithEventRow) => {
  const { event } = row;
  const { location, visits, ...fields } = event;
  return Schema.decodeUnknownEffect(VisitWithEvent)({
    ...toEncoded(
      row,
      row.guests.map((guest) => guest.id),
    ),
    guests: row.guests,
    otherGuests: visits.flatMap((visit) => visit.guests),
    event: {
      ...fields,
      startsAt: event.startsAt.toISOString(),
      createdAt: event.createdAt.toISOString(),
      updatedAt: event.updatedAt.toISOString(),
      location: {
        ...location,
        createdAt: location.createdAt.toISOString(),
        updatedAt: location.updatedAt.toISOString(),
      },
    },
  });
};

export const fromRowsWithEvent = (rows: readonly VisitWithEventRow[]) =>
  Effect.forEach(rows, fromRowWithEvent);
