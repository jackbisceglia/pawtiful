import * as Cloudflare from "@alchemy.run/cloudflare";
import {
  PostgresBranch,
  PostgresDatabase,
  PostgresRole,
} from "@alchemy.run/planetscale";
import { Stage } from "alchemy";
import { adopt } from "alchemy/AdoptPolicy";
import { retain } from "alchemy/RemovalPolicy";
import { Context, Effect, type Redacted } from "effect";

import { isProductionStage } from "./stage.js";

const PRODUCTION_BRANCH = "production";
const DATABASE_ID = "PawtifulPostgres";
const MIGRATIONS_DIR = "packages/core/migrations";

const DatabaseBranch = Effect.gen(function* () {
  const stage = yield* Stage;
  if (isProductionStage(stage)) {
    const database = yield* PostgresDatabase(DATABASE_ID, {
      name: "pawtiful",
      region: { slug: "us-east" },
      clusterSize: "PS_5",
      replicas: 0,
      defaultBranch: PRODUCTION_BRANCH,
      migrations: MIGRATIONS_DIR,
    }).pipe(adopt(), retain());

    return { database, branch: PRODUCTION_BRANCH };
  }

  const database = yield* PostgresDatabase.ref(DATABASE_ID, {
    stage: "production",
  });
  const branch = yield* PostgresBranch("PawtifulPostgresBranch", {
    database,
    parentBranch: PRODUCTION_BRANCH,
    replicas: 0,
    migrations: MIGRATIONS_DIR,
  });

  return { database, branch };
});

export const Planetscale = Effect.gen(function* () {
  const { database, branch } = yield* DatabaseBranch;
  const role = yield* PostgresRole("PawtifulPostgresWorkerRole", {
    database,
    branch,
    inheritedRoles: ["pg_read_all_data", "pg_write_all_data"],
  });

  return { database, role };
});

export const LocalPostgres = Context.Reference<
  | {
      readonly url: Redacted.Redacted;
      readonly origin: Cloudflare.Hyperdrive.DevOrigin;
    }
  | undefined
>("@pawtiful/infra/LocalPostgres", { defaultValue: () => undefined });

export const DatabaseHyperdrive = Effect.gen(function* () {
  const local = yield* LocalPostgres;
  const role = local
    ? { origin: local.origin, pooledOrigin: local.origin }
    : (yield* Planetscale).role;

  return yield* Cloudflare.Hyperdrive.Connection("PawtifulPostgresHyperdrive", {
    origin: role.origin,
    dev: role.pooledOrigin,
    caching: { disabled: true },
    originConnectionLimit: 5,
  });
});
