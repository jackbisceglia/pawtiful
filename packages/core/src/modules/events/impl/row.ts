import { Effect, Schema } from "effect";

import { EventWithVisits } from "../../visits/contract/schema.js";
import { Event, EventInsert } from "../contract/schema.js";
import type { eventsTable } from "../contract/sql.js";

const decodeEvent = Schema.decodeEffect(Event);
const encodeEventInsert = Schema.encodeEffect(EventInsert);
const decodeEventWithVisits = Schema.decodeEffect(EventWithVisits);

export type EventRow = typeof eventsTable.$inferSelect;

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

/** Full Event columns plus the hydrated Visit/User/Guest graph from `listByLocation`. */
export type EventWithVisitsRow = EventRow & {
  readonly visits: readonly VisitRow[];
};

/** The encoded `Event` for a row, shared by both decoders. */
const toEncoded = (row: EventRow): typeof Event.Encoded => ({
  id: row.id,
  _tag: row._tag,
  locationId: row.locationId,
  startsAt: row.startsAt.toISOString(),
  details: row.details,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** Decodes an `events` row into an `Event`. */
export const fromRow = (row: EventRow) => decodeEvent(toEncoded(row));

/** Encodes an `EventInsert`, converting the ISO `startsAt` to a `Date`. */
export const toInsert = (
  input: EventInsert,
): Effect.Effect<typeof eventsTable.$inferInsert, Schema.SchemaError> =>
  encodeEventInsert(input).pipe(
    Effect.map((encoded) => ({
      id: encoded.id,
      _tag: encoded._tag,
      locationId: encoded.locationId,
      startsAt: new Date(encoded.startsAt),
      details: encoded.details,
    })),
  );

/** Decodes one schedule row, mapping Better Auth's `name` / `image` columns. */
export const fromScheduleRow = (row: EventWithVisitsRow) => {
  const encoded: typeof EventWithVisits.Encoded = {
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
  };

  return decodeEventWithVisits(encoded);
};
