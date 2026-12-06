import * as Cloudflare from "@alchemy.run/cloudflare";
import * as AlchemyPlanetscale from "@alchemy.run/planetscale";
import { Stack } from "alchemy";
import { adopt } from "alchemy/AdoptPolicy";
import { retain } from "alchemy/RemovalPolicy";
import { Effect } from "effect";

export const database = {
  id: "PawtifulPostgresDatabase",
  name: "pawtiful",
  branches: {
    production: "production",
  },
  migrationsTable: "pawtiful_postgres_migrations",
} as const;

/**
 * One PlanetScale PostgreSQL database is owned by the production stage.
 * Every other stage references that database and owns an isolated branch.
 */
export const Planetscale = Effect.gen(function* () {
  const stack = yield* Stack;
  const stage = stack.stage;

  const databaseResource =
    stage === "production"
      ? yield* AlchemyPlanetscale.PostgresDatabase(database.id, {
          name: database.name,
          region: { slug: "us-east" },
          clusterSize: "PS_5",
          replicas: 0,
          defaultBranch: database.branches.production,
        }).pipe(adopt(), retain())
      : yield* AlchemyPlanetscale.PostgresDatabase.ref(database.id, {
          stage: "production",
        });

  const branch =
    stage === "production"
      ? database.branches.production
      : yield* AlchemyPlanetscale.PostgresBranch("PawtifulPostgresBranch", {
          database: databaseResource,
          parentBranch: database.branches.production,
          replicas: 0,
        });

  const role = yield* AlchemyPlanetscale.PostgresRole(
    "PawtifulPostgresWorkerRole",
    {
      database: databaseResource.name,
      branch,
      inheritedRoles: ["pg_read_all_data", "pg_write_all_data"],
      successor: "postgres",
    },
  );

  return { database: databaseResource, role };
});

/** Cloudflare Hyperdrive connection used by Workers. */
export const DatabaseHyperdrive = Effect.gen(function* () {
  const planetscale = yield* Planetscale;

  return yield* Cloudflare.Hyperdrive.Connection("PawtifulPostgresHyperdrive", {
    origin: planetscale.role.origin,
    dev: planetscale.role.pooledOrigin,
    caching: { disabled: true },
    originConnectionLimit: 5,
  });
});
