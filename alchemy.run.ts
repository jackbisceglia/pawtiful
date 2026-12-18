import * as Cloudflare from "@alchemy.run/cloudflare";
import * as AlchemyPlanetscale from "@alchemy.run/planetscale";
import ApiLive from "@pawtiful/api/worker";
import { floorToQuarterHour } from "@pawtiful/core/lib/schema";
import { Api, bindApiService, bindApiUrl } from "@pawtiful/infra/api";
import { DatabaseHyperdrive, Planetscale } from "@pawtiful/infra/database";
import { SeedDev } from "@pawtiful/infra/seed-dev";
import { isDevStage } from "@pawtiful/infra/stage";
import { Photos } from "@pawtiful/infra/storage";
import { bindWebUrl } from "@pawtiful/infra/web";
import { Zone } from "@pawtiful/infra/zone";
import * as Alchemy from "alchemy";
import { DateTime, Effect, Layer } from "effect";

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
    const hyperdrive = yield* DatabaseHyperdrive;
    const photos = yield* Photos;

    if (
      (yield* Alchemy.AlchemyContext).dev &&
      isDevStage(yield* Alchemy.Stage)
    ) {
      yield* SeedDev({
        quarter: DateTime.formatIso(floorToQuarterHour(yield* DateTime.now)),
      });
    }

    const api = yield* Api;
    const web = yield* Web;

    yield* bindApiUrl(api, api);
    yield* bindWebUrl(api, web);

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
  }).pipe(Effect.provide(ApiLive)),
);
