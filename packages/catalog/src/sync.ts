import { Database } from "@pawtiful/core/lib/database/service";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { Effect, Schema } from "effect";

import { CatalogLocations } from "./locations.js";
import { LocationCatalog, type LocationCatalogInput } from "./schema.js";

export const syncLocations = Effect.fn("Catalog.syncLocations")(function* (
  catalog: LocationCatalogInput = CatalogLocations,
) {
  const entries = yield* Schema.decodeEffect(LocationCatalog)(catalog);
  const database = yield* Database;
  const locations = yield* Locations;

  yield* database.transaction(() =>
    Effect.forEach(entries, locations.upsert, { discard: true }),
  );
});
