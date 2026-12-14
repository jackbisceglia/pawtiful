import { Effect, Schema } from "effect";

import { Event, EventInsert } from "../contract/schema.js";
import type { EventInsertRow, EventRow } from "../contract/sql.js";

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
): Effect.Effect<EventInsertRow, Schema.SchemaError> =>
  Schema.encodeEffect(EventInsert)(input).pipe(
    Effect.map((encoded) => ({
      ...encoded,
      startsAt: new Date(encoded.startsAt),
    })),
  );
