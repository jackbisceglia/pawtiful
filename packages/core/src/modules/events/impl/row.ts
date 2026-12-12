import { Effect, Schema } from "effect";

import { EventWithVisits } from "../../visits/contract/schema.js";
import { Event, EventInsert } from "../contract/schema.js";
import type { eventsTable } from "../contract/sql.js";

const decodeEvent = Schema.decodeEffect(Event);
const encodeEventInsert = Schema.encodeEffect(EventInsert);
const decodeEventWithVisits = Schema.decodeEffect(EventWithVisits);

type EventRow = typeof eventsTable.$inferSelect;

type VisitRow = {
  readonly id: string;
  readonly createdAt: Date;
  readonly user: {
    readonly id: string;
    readonly name: string;
    readonly image: string | null;
  };
  readonly guests: readonly {
    readonly id: string;
    readonly name: string;
    readonly photo: string;
  }[];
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

export const fromRow = (row: EventRow) => decodeEvent(toEncoded(row));

export const toInsert = (
  input: EventInsert,
): Effect.Effect<typeof eventsTable.$inferInsert, Schema.SchemaError> =>
  encodeEventInsert(input).pipe(
    Effect.map((encoded) => ({
      ...encoded,
      startsAt: new Date(encoded.startsAt),
    })),
  );

/** Decodes one schedule row, mapping Better Auth's `name` / `image` columns. */
export const fromScheduleRow = (row: EventWithVisitsRow) =>
  decodeEventWithVisits({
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
