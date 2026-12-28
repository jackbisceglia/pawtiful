import type { PostgresRole } from "@alchemy.run/planetscale";
import { Database } from "@pawtiful/core/lib/database/service";
import { LocationInsert } from "@pawtiful/core/modules/locations/contract/schema";
import { SEED_LOCATIONS } from "@pawtiful/core/modules/locations/impl/catalog";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import { seedLocations } from "@pawtiful/core/modules/locations/impl/seed";
import { Action } from "alchemy";
import { Effect, Layer, Schema } from "effect";

// Use the catalog itself as the revision so edits don't need a version bump.
const revision = Schema.encodeSync(
  Schema.fromJsonString(Schema.Array(LocationInsert)),
)(SEED_LOCATIONS);

type SeedInput = { readonly roleId: string; readonly revision: string };

export const seedLocationCatalog = (
  role: Pick<PostgresRole, "id" | "connectionUrl">,
) => {
  const SeedLocations = Action(
    "SeedLocations",
    Effect.gen(function* () {
      // Capture the stage's direct connection after migrations. It stays out of the action input.
      const url = yield* role.connectionUrl;
      const layer = LocationsLayer.pipe(Layer.provide(Database.layer(url)));

      return (_input: SeedInput) => seedLocations.pipe(Effect.provide(layer));
    }),
  );

  return SeedLocations({ roleId: role.id, revision });
};
