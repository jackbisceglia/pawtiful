import { Effect, Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import { LocationInsert } from "../contract/schema.js";
import { Locations } from "../contract/service.js";

/**
 * Griggs Park, Brookline, MA — the MVP's seeded `Location`.
 *
 * The id is a committed 12-character `DisplayId` so park URLs and QR codes stay
 * stable across environments and reseeds. Coordinates are the park's centre
 * (33 Griggs Rd, Brookline, MA 02446).
 */
export const GRIGGS_PARK: LocationInsert = Schema.decodeSync(LocationInsert)({
  id: "griggs-park1",
  title: "Griggs Park",
  address: null,
  city: "Brookline",
  region: "MA",
  zip: "02446",
  country: "US",
  latitude: 42.3389,
  longitude: -71.1266,
  timezone: "America/New_York",
});

/** Every `Location` the MVP seeds. */
export const SEED_LOCATIONS: readonly LocationInsert[] = [GRIGGS_PARK];

/** Upserts every seed `Location`; running it repeatedly leaves the same rows. */
export const seedLocations: Effect.Effect<
  void,
  DatabaseError | Schema.SchemaError,
  Locations
> = Effect.gen(function* () {
  const locations = yield* Locations;

  yield* Effect.forEach(
    SEED_LOCATIONS,
    (location) => locations.upsert(location),
    {
      concurrency: 1,
    },
  );
}).pipe(Effect.withSpan("Locations.seed"));
