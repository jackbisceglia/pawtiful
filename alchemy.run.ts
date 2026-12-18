import * as Cloudflare from "@alchemy.run/cloudflare";
import * as AlchemyPlanetscale from "@alchemy.run/planetscale";
import ApiLive from "@pawtiful/api/worker";
import { floorToQuarterHour } from "@pawtiful/core/lib/schema";
import { Api, bindApiService, bindApiUrl } from "@pawtiful/infra/api";
import {
  DatabaseHyperdrive,
  LocalPostgres,
  Planetscale,
} from "@pawtiful/infra/database";
import { SeedDev } from "@pawtiful/infra/seed-dev";
import { isDevStage } from "@pawtiful/infra/stage";
import { Photos } from "@pawtiful/infra/storage";
import { bindWebUrl } from "@pawtiful/infra/web";
import { Zone } from "@pawtiful/infra/zone";
import * as Alchemy from "alchemy";
import { Config, Context, DateTime, Effect, Layer, Redacted } from "effect";

import Web from "./packages/web/resource.ts";

const dev = Effect.gen(function* () {
  return (
    (yield* Alchemy.AlchemyContext).dev && isDevStage(yield* Alchemy.Stage)
  );
});

const local = Effect.gen(function* () {
  return (
    (yield* dev) &&
    (yield* Config.Boolean("PAWTIFUL_DEV_PGLITE").pipe(
      Config.withDefault(false),
      Effect.orDie,
    ))
  );
});

// Run the actual Workers against a disposable, migrated database before the first cloud deploy.
const localDatabase = Effect.gen(function* () {
  if (!(yield* local)) return;
  const { DatabaseTest, DatabaseTestUrl } = yield* Effect.promise(
    () => import("@pawtiful/core/lib/database/testing"),
  );
  const database = yield* Layer.build(DatabaseTest());
  const connectionUrl = Context.get(database, DatabaseTestUrl);
  const url = new URL(Redacted.value(connectionUrl));
  const origin = {
    scheme: "postgresql",
    host: url.hostname,
    port: Number(url.port),
    user: url.username,
    password: Redacted.make(url.password),
    database: url.pathname.slice(1),
    sslmode: "disable",
  } satisfies Cloudflare.Hyperdrive.DevOrigin;
  return { origin, url: connectionUrl };
});

export default Alchemy.Stack(
  "pawtiful",
  {
    providers: Layer.provideMerge(
      Cloudflare.providers(),
      AlchemyPlanetscale.providers(),
    ),
    state: Layer.unwrap(
      local.pipe(
        Effect.map((enabled) =>
          enabled ? Alchemy.inMemoryState() : Cloudflare.state(),
        ),
      ),
    ),
  },
  Effect.gen(function* () {
    yield* Zone;

    const planetscale = (yield* LocalPostgres) ? undefined : yield* Planetscale;
    const hyperdrive = yield* DatabaseHyperdrive;
    const photos = yield* Photos;

    if (yield* dev) {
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
      databaseId: planetscale?.database.id,
      databaseName: planetscale?.database.name,
      branchName: planetscale?.role.branch,
      hyperdriveId: hyperdrive.hyperdriveId,
      hyperdriveCachingDisabled: hyperdrive.Props.caching?.disabled,
      photosBucketName: photos.bucketName,
      apiWorkerName: api.workerName,
      apiWorkerUrl: api.url,
      webWorkerName: web.workerName,
      webWorkerUrl: web.url,
    };
  }).pipe(
    Effect.provide(ApiLive),
    Effect.provideServiceEffect(LocalPostgres, localDatabase),
  ),
);
