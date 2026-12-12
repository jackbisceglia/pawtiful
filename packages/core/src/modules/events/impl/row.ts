import { Effect, Schema } from "effect";

import type { guestsTable } from "../../guests/contract/sql.js";
import type { usersTable } from "../../users/contract/sql.js";
import type { visitsTable } from "../../visits/contract/sql.js";
import { EventWithVisits } from "../../visits/contract/schema.js";
import { Event, EventInsert } from "../contract/schema.js";
import type { eventsTable } from "../contract/sql.js";

type EventRow = typeof eventsTable.$inferSelect;

type VisitRow = Pick<typeof visitsTable.$inferSelect, "id" | "createdAt"> & {
  readonly user: Pick<typeof usersTable.$inferSelect, "id" | "name" | "image">;
  readonly guests: readonly Pick<
    typeof guestsTable.$inferSelect,
    "id" | "name" | "photo"
  >[];
};

type EventWithVisitsRow = EventRow & {
  readonly visits: readonly VisitRow[];
};

const toEncoded = (row: EventRow): typeof Event.Encoded => ({
  id: row.id,
  _tag: row._tag,
  locationId: row.locationId,
  startsAt: row.startsAt.toISOString(),
  details: row.details,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export const fromRow = (row: EventRow) =>
  Schema.decodeEffect(Event)(toEncoded(row));

export const toInsert = (
  input: EventInsert,
): Effect.Effect<typeof eventsTable.$inferInsert, Schema.SchemaError> =>
  Schema.encodeEffect(EventInsert)(input).pipe(
    Effect.map((encoded) => ({
      ...encoded,
      startsAt: new Date(encoded.startsAt),
    })),
  );

const fromScheduleRow = (row: EventWithVisitsRow) =>
  Schema.decodeEffect(EventWithVisits)({
    ...toEncoded(row),
    visits: row.visits.map((visit) => ({
      visitId: visit.id,
      user: {
        id: visit.user.id,
        displayName: visit.user.name,
        photo: visit.user.image,
      },
      guests: visit.guests,
      createdAt: visit.createdAt.toISOString(),
    })),
  });

export const fromScheduleRows = (rows: readonly EventWithVisitsRow[]) =>
  Effect.forEach(rows, fromScheduleRow);
