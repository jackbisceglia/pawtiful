import type * as Cloudflare from "@alchemy.run/cloudflare";
import { Postgres } from "@alchemy.run/drizzle/Postgres";
import type { PgPoolConfig } from "@effect/sql-pg/PgClient";
import type { EffectPgDatabase } from "drizzle-orm/effect-postgres";
import { Context, Layer } from "effect";
import type * as Effect from "effect/Effect";
import type * as Redacted from "effect/Redacted";

import { relations } from "./definitions/relations.js";

export type DatabaseClientOptions = Omit<PgPoolConfig, "url">;

/** Provides Drizzle queries and transactions over PostgreSQL. */
export class Database extends Context.Service<
  Database,
  EffectPgDatabase<typeof relations>
>()("@pawtiful/core/Database") {
  /** Builds a PostgreSQL layer from a connection URL. Each scope opens its pool on demand. */
  static layer<E, R>(
    url: Effect.Effect<Redacted.Redacted, E, R>,
    client: DatabaseClientOptions = {},
  ) {
    return Layer.effect(Database, Postgres(url, { relations, client }));
  }

  /** Builds a PostgreSQL layer from a Worker’s Hyperdrive binding. */
  static layerHyperdrive(hyperdrive: Cloudflare.Hyperdrive.ConnectClient) {
    // Named prepared statements cannot be reused if Hyperdrive switches sessions.
    return Database.layer(hyperdrive.connectionString, { prepare: false });
  }
}
