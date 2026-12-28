import { Effect } from "effect";

import { Locations } from "../contract/service.js";
import { SEED_LOCATIONS } from "./catalog.js";

export const seedLocations = Effect.gen(function* () {
  const locations = yield* Locations;

  yield* Effect.forEach(SEED_LOCATIONS, locations.upsert, { discard: true });
}).pipe(Effect.withSpan("Locations.seed"));
