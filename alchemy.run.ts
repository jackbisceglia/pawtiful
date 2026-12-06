import * as Cloudflare from "@alchemy.run/cloudflare";
import * as AlchemyPlanetscale from "@alchemy.run/planetscale";
import * as Alchemy from "alchemy";
import { Effect, Layer } from "effect";

import ApiWorker, { bindApiUrl } from "@pawtiful/api/worker";
import {
  DatabaseHyperdrive,
  Planetscale,
} from "@pawtiful/core/lib/database/clients/postgres/resource";
import Web, { bindWebUrl } from "./packages/web/resource.ts";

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
    const planetscale = yield* Planetscale;
    const hyperdrive = yield* DatabaseHyperdrive;

    const web = yield* Web;
    const apiWorker = yield* ApiWorker;

    // Move these reverse dependencies into Worker props once Website.Vite
    // supports separate definition and implementation declarations.
    yield* bindApiUrl(apiWorker, apiWorker);
    yield* bindWebUrl(apiWorker, web);

    return {
      databaseId: planetscale.database.id,
      databaseName: planetscale.database.name,
      branchName: planetscale.role.branch,
      hyperdriveId: hyperdrive.hyperdriveId,
      hyperdriveCachingDisabled: hyperdrive.Props.caching?.disabled,
      apiWorkerName: apiWorker.workerName,
      apiWorkerUrl: apiWorker.url,
      webWorkerName: web.workerName,
      webWorkerUrl: web.url,
    };
  }),
);
