import type { PostgresRole } from "@alchemy.run/planetscale";
import { LocationCatalog } from "@pawtiful/catalog";
import { Database } from "@pawtiful/core/lib/database/service";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import { Action } from "alchemy";
import { Effect, Layer, Schema } from "effect";

type SeedInput = {
  readonly roleId: string;
  readonly locations: typeof LocationCatalog.Encoded;
};

export const seedLocationCatalog = (
  role: Pick<PostgresRole, "id" | "connectionUrl">,
  catalog: typeof LocationCatalog.Encoded,
) => {
  const SeedLocations = Action(
    "SeedLocations",
    Effect.gen(function* () {
      // Keep the stage's direct connection out of the action input.
      const url = yield* role.connectionUrl;
      const SeedLayer = LocationsLayer.pipe(
        Layer.provideMerge(Database.layer(url)),
      );

      return Effect.fn("Locations.seed")(function* (input: SeedInput) {
        const entries = yield* Schema.decodeEffect(LocationCatalog)(
          input.locations,
        );
        const database = yield* Database;
        const locations = yield* Locations;
        yield* database.transaction(() =>
          Effect.forEach(entries, locations.upsert, { discard: true }),
        );
      }, Effect.provide(SeedLayer));
    }),
  );

  return SeedLocations({ roleId: role.id, locations: catalog });
};
