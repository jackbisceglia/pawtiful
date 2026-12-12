import { Effect, Schema } from "effect";

import { Location, LocationInsert } from "../contract/schema.js";
import { locationsTable } from "../contract/sql.js";

type LocationRow = typeof locationsTable.$inferSelect;

/**
 * Decodes a `locations` row into a validated `Location`.
 *
 * The intermediate value is typed as `Location`'s encoded shape, so a column
 * added to or removed from the table fails to compile here instead of drifting
 * silently; the decode then validates the stored values at runtime.
 */
export const fromRow = (
  row: LocationRow,
): Effect.Effect<Location, Schema.SchemaError> => {
  const encoded: Schema.Codec.Encoded<typeof Location> = {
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

  return Schema.decodeEffect(Location)(encoded);
};

/**
 * Encodes a `LocationInsert` into the columns of an `insert`/`upsert` value.
 *
 * Assigning each field explicitly keeps the encoded shape checked against
 * `locationsTable.$inferInsert` at compile time.
 */
export const toInsert = (
  input: LocationInsert,
): Effect.Effect<typeof locationsTable.$inferInsert, Schema.SchemaError> =>
  Schema.encodeEffect(LocationInsert)(input).pipe(
    Effect.map((encoded) => ({
      id: encoded.id,
      title: encoded.title,
      address: encoded.address,
      city: encoded.city,
      region: encoded.region,
      zip: encoded.zip,
      country: encoded.country,
      latitude: encoded.latitude,
      longitude: encoded.longitude,
      timezone: encoded.timezone,
    })),
  );
