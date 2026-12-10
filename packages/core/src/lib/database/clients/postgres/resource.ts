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
  /**
   * Committed `drizzle-kit generate` output (`pnpm db:generate`), relative to
   * the repository root where `alchemy` runs.
   */
  migrations: "./packages/core/migrations",
} as const;

/**
 * One PlanetScale PostgreSQL database is owned by the production stage.
 * Every other stage references that database and owns an isolated branch.
 *
 * The database (production) or branch (other stages) applies pending
 * committed migrations on deploy, tracked in Alchemy's `__alchemy_migrations`
 * table. Deploys never generate migrations.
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
          migrations: database.migrations,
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
          migrations: database.migrations,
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
