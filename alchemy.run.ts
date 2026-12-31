import * as Cloudflare from "@alchemy.run/cloudflare";
import * as AlchemyPlanetscale from "@alchemy.run/planetscale";
import ApiWorkerLayer from "@pawtiful/api/worker";
import { Locations } from "@pawtiful/catalog/locations";
import { Api } from "@pawtiful/infra/api";
import { defineApiBindings, defineWebBindings } from "@pawtiful/infra/bindings";
import { DatabaseHyperdrive, Planetscale } from "@pawtiful/infra/database";
import { syncLocationCatalog } from "@pawtiful/infra/catalog";
import { Photos } from "@pawtiful/infra/storage";
import { Zone } from "@pawtiful/infra/zone";
import * as Alchemy from "alchemy";
import { Effect, Layer } from "effect";

import Web from "./packages/web/resource.ts";

export default Alchemy.Stack(
  "pawtiful",
  {
    providers: Layer.provideMerge(
      Cloudflare.providers(),
      AlchemyPlanetscale.providers(),
    ),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    yield* Zone;

    const planetscale = yield* Planetscale;
    yield* syncLocationCatalog(planetscale.role, Locations);

    const hyperdrive = yield* DatabaseHyperdrive;
    const photos = yield* Photos;

    const api = yield* Api;
    const web = yield* Web;

    yield* defineApiBindings({ api, web });
    yield* defineWebBindings({ api, web });

    return {
      databaseId: planetscale.database.id,
      databaseName: planetscale.database.name,
      branchName: planetscale.role.branch,
      hyperdriveId: hyperdrive.hyperdriveId,
      hyperdriveCachingDisabled: hyperdrive.Props.caching?.disabled,
      photosBucketName: photos.bucketName,
      apiWorkerName: api.workerName,
      apiWorkerUrl: api.url,
      webWorkerName: web.workerName,
      webWorkerUrl: web.url,
    };
  }).pipe(Effect.provide(ApiWorkerLayer)),
);
