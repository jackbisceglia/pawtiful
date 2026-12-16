import * as Cloudflare from "@alchemy.run/cloudflare";
import * as AlchemyPlanetscale from "@alchemy.run/planetscale";
import { Stage } from "alchemy";
import { adopt } from "alchemy/AdoptPolicy";
import { retain } from "alchemy/RemovalPolicy";
import { Boolean, Effect } from "effect";

import { isProductionStage, PRODUCTION_STAGE } from "./stage.js";

const DATABASE_ID = "PawtifulPostgresDatabase";
const DATABASE_NAME = "pawtiful";
const MIGRATIONS_DIR = "packages/core/migrations";

export const Planetscale = Effect.gen(function* () {
  const stage = yield* Stage;
  const production = isProductionStage(stage);

  const database = yield* Boolean.match(production, {
    onTrue: () =>
      AlchemyPlanetscale.PostgresDatabase(DATABASE_ID, {
        name: DATABASE_NAME,
        region: { slug: "us-east" },
        clusterSize: "PS_5",
        replicas: 0,
        defaultBranch: PRODUCTION_STAGE,
        migrations: MIGRATIONS_DIR,
      }).pipe(adopt(), retain()),
    onFalse: () =>
      AlchemyPlanetscale.PostgresDatabase.ref(DATABASE_ID, {
        stage: PRODUCTION_STAGE,
      }),
  });

  const branch = yield* Boolean.match(production, {
    onTrue: () => Effect.succeed(PRODUCTION_STAGE),
    onFalse: () =>
      AlchemyPlanetscale.PostgresBranch("PawtifulPostgresBranch", {
        database,
        parentBranch: PRODUCTION_STAGE,
        replicas: 0,
        migrations: MIGRATIONS_DIR,
      }),
  });

  const role = yield* AlchemyPlanetscale.PostgresRole(
    "PawtifulPostgresWorkerRole",
    {
      database,
      branch,
      inheritedRoles: ["pg_read_all_data", "pg_write_all_data"],
    },
  );

  return { database, role };
});

export const DatabaseHyperdrive = Effect.gen(function* () {
  const planetscale = yield* Planetscale;

  return yield* Cloudflare.Hyperdrive.Connection("PawtifulPostgresHyperdrive", {
    origin: planetscale.role.origin,
    dev: planetscale.role.pooledOrigin,
    caching: { disabled: true },
    originConnectionLimit: 5,
  });
});
