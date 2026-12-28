import type { PostgresRole } from "@alchemy.run/planetscale";
import type { LocationCatalogInput } from "@pawtiful/catalog/locations/schema";
import { syncLocations } from "@pawtiful/catalog/locations/sync";
import { Database } from "@pawtiful/core/lib/database/service";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import { Action } from "alchemy";
import { Effect, Layer } from "effect";

type SyncInput = {
  readonly roleId: string;
  readonly locations: LocationCatalogInput;
};

export const syncLocationCatalog = (
  role: Pick<PostgresRole, "id" | "connectionUrl">,
  locations: LocationCatalogInput,
) => {
  const SyncLocations = Action(
    "SyncLocations",
    Effect.gen(function* () {
      // Keep the stage's direct connection out of the action input.
      const url = yield* role.connectionUrl;
      const SyncLayer = Layer.provideMerge(
        LocationsLayer,
        Database.layer(url),
      );

      return (input: SyncInput) =>
        Effect.provide(syncLocations(input.locations), SyncLayer);
    }),
  );

  return SyncLocations({ roleId: role.id, locations });
};
