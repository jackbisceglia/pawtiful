import type { PostgresRole } from "@alchemy.run/planetscale";
import type { LocationCatalog } from "@pawtiful/catalog";
import { syncLocations } from "@pawtiful/catalog/sync";
import { Database } from "@pawtiful/core/lib/database/service";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import { Action } from "alchemy";
import { Effect, Layer } from "effect";

type SyncInput = {
  readonly roleId: string;
  readonly locations: typeof LocationCatalog.Encoded;
};

export const syncLocationCatalog = (
  role: Pick<PostgresRole, "id" | "connectionUrl">,
  catalog: typeof LocationCatalog.Encoded,
) => {
  const SyncLocations = Action(
    "SyncLocations",
    Effect.gen(function* () {
      // Keep the stage's direct connection out of the action input.
      const url = yield* role.connectionUrl;
      const SyncLayer = LocationsLayer.pipe(
        Layer.provideMerge(Database.layer(url)),
      );

      return (input: SyncInput) =>
        syncLocations(input.locations).pipe(Effect.provide(SyncLayer));
    }),
  );

  return SyncLocations({ roleId: role.id, locations: catalog });
};
