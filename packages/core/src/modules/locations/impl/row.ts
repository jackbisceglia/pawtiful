import { Schema } from "effect";
import type * as Effect from "effect/Effect";

import { Location, LocationInsert } from "../contract/schema.js";
import type { locationsTable } from "../contract/sql.js";

const decodeLocation = Schema.decodeEffect(Location);
const encodeLocationInsert = Schema.encodeEffect(LocationInsert);

/** Decodes a `locations` row into a `Location`. */
export const fromRow = (row: typeof locationsTable.$inferSelect) => {
  const encoded: typeof Location.Encoded = {
    id: row.id,
    title: row.title,
    address: row.address,
    city: row.city,
    region: row.region,
    zip: row.zip,
    country: row.country,
    latitude: row.latitude,
    longitude: row.longitude,
    timezone: row.timezone,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };

  return decodeLocation(encoded);
};

/** Encodes a `LocationInsert`; its encoded shape is the `locations` insert. */
export const toInsert = (
  input: LocationInsert,
): Effect.Effect<typeof locationsTable.$inferInsert, Schema.SchemaError> =>
  encodeLocationInsert(input);
