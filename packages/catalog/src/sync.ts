import { Database } from "@pawtiful/core/lib/database/service";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { Effect, Schema } from "effect";

import { LocationCatalog, Locations as defaultLocations } from "./index.js";

export const syncLocations = Effect.fn("Catalog.syncLocations")(function* (
  catalog: typeof LocationCatalog.Encoded = defaultLocations,
) {
  const entries = yield* Schema.decodeEffect(LocationCatalog)(catalog);
  const database = yield* Database;
  const locations = yield* Locations;

  yield* database.transaction(() =>
    Effect.forEach(entries, locations.upsert, { discard: true }),
  );
});
