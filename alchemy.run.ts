import * as Cloudflare from "@alchemy.run/cloudflare";
import * as AlchemyPlanetscale from "@alchemy.run/planetscale";
import ApiWorkerLayer from "@pawtiful/api/worker";
import { Locations } from "@pawtiful/catalog/locations";
import { Api, bindApiService, bindApiUrl } from "@pawtiful/infra/api";
import { DatabaseHyperdrive, Planetscale } from "@pawtiful/infra/database";
import { syncLocationCatalog } from "@pawtiful/infra/catalog";
import { Photos } from "@pawtiful/infra/storage";
import { bindWebUrl } from "@pawtiful/infra/web";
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

    yield* bindApiUrl(api, api);
    yield* bindWebUrl(api, web);

    yield* bindWebUrl(web, web);
    yield* bindApiUrl(web, api);
    yield* bindApiService(web, api);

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
