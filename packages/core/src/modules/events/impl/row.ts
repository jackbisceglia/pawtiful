import { Effect, Schema } from "effect";

import { EventWithVisits } from "../../visits/contract/schema.js";
import { Event, EventInsert } from "../contract/schema.js";
import { eventsTable } from "../contract/sql.js";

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

/** Decodes a persisted Event row, converting Drizzle `Date`s to the domain's ISO strings. */
export const fromRow = (row: EventRow) =>
  decodeEvent({
    id: row.id,
    _tag: row._tag,
    locationId: row.locationId,
    startsAt: row.startsAt.toISOString(),
    details: row.details,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  } satisfies typeof Event.Encoded);

/** Encodes an Event insert for Drizzle, converting the domain ISO string to a `Date`. */
export const toInsert = (input: EventInsert) =>
  encodeEventInsert(input).pipe(
    Effect.map(
      (encoded) =>
        ({
          id: encoded.id,
          _tag: encoded._tag,
          locationId: encoded.locationId,
          startsAt: new Date(encoded.startsAt),
          details: encoded.details,
        }) satisfies typeof eventsTable.$inferInsert,
    ),
  );

/** Decodes one hydrated schedule row, mapping Better Auth's `name`/`image` columns. */
export const fromScheduleRow = (row: EventWithVisitsRow) =>
  decodeEventWithVisits({
    id: row.id,
    _tag: row._tag,
    locationId: row.locationId,
    startsAt: row.startsAt.toISOString(),
    details: row.details,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    visits: row.visits.map((visit) => ({
      visitId: visit.id,
      user: {
        id: visit.user.id,
        displayName: visit.user.name,
        photo: visit.user.image,
      },
      guests: visit.guests.map((guest) => ({
        id: guest.id,
        name: guest.name,
        photo: guest.photo,
      })),
      createdAt: visit.createdAt.toISOString(),
    })),
  } satisfies typeof EventWithVisits.Encoded);
