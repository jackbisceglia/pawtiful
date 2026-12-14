import { Effect, Schema } from "effect";

import { LocationInsert } from "../contract/schema.js";
import { Locations } from "../contract/service.js";

// Keep this ID stable across reseeds so printed QR codes still work.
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

export const SEED_LOCATIONS: readonly LocationInsert[] = [GRIGGS_PARK];

export const seedLocations = Effect.gen(function* () {
  const locations = yield* Locations;

  yield* Effect.forEach(SEED_LOCATIONS, locations.upsert, { discard: true });
}).pipe(Effect.withSpan("Locations.seed"));
