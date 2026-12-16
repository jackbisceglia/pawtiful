import * as Cloudflare from "@alchemy.run/cloudflare";
import * as AlchemyPlanetscale from "@alchemy.run/planetscale";
import ApiLive from "@pawtiful/api/worker";
import { Api, bindApiUrl } from "@pawtiful/infra/api";
import { DatabaseHyperdrive, Planetscale } from "@pawtiful/infra/database";
import { Photos } from "@pawtiful/infra/storage";
import { bindWebUrl } from "@pawtiful/infra/web";
import { Zone } from "@pawtiful/infra/zone";
import * as Alchemy from "alchemy";
import { Effect, Layer } from "effect";

import Web from "./packages/web/resource.ts";

export default Alchemy.Stack(
  "pawtiful",
  {
    providers: Layer.merge(
      Cloudflare.providers(),
      AlchemyPlanetscale.providers(),
    ),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const zone = yield* Zone;
    const planetscale = yield* Planetscale;
    const hyperdrive = yield* DatabaseHyperdrive;
    const photos = yield* Photos;
    const api = yield* Api;
    const web = yield* Web;

    // Website.Vite needs the API in its props, so bind the reverse dependency here.
    yield* bindApiUrl(api, api);
    yield* bindWebUrl(api, web);

    return {
      zoneId: zone?.zoneId,
      databaseId: planetscale.database.id,
      databaseName: planetscale.database.name,
      branchName: planetscale.role.branch,
      hyperdriveId: hyperdrive.hyperdriveId,
      hyperdriveCachingDisabled: hyperdrive.caching.disabled,
      photosBucketName: photos.bucketName,
      apiWorkerName: api.workerName,
      apiWorkerUrl: api.url,
      webWorkerName: web.workerName,
      webWorkerUrl: web.url,
    };
  }).pipe(Effect.provide(ApiLive)),
);
