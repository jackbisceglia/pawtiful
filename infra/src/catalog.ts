import type { PostgresRole } from "@alchemy.run/planetscale";
import { CatalogLocations, type LocationCatalogInput } from "@pawtiful/catalog";
import { syncLocations } from "@pawtiful/catalog/sync";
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
  locations: LocationCatalogInput = CatalogLocations,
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
