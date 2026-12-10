import type * as Cloudflare from "@alchemy.run/cloudflare";
import { Postgres } from "@alchemy.run/drizzle/Postgres";
import type { PgPoolConfig } from "@effect/sql-pg/PgClient";
import type { EffectPgDatabase } from "drizzle-orm/effect-postgres";
import { Context, Layer } from "effect";
import type * as Effect from "effect/Effect";
import type * as Redacted from "effect/Redacted";

import { relations } from "./definitions/relations.js";

/** `@effect/sql-pg` pool options. The URL is supplied separately. */
export type DatabaseClientOptions = Omit<PgPoolConfig, "url">;

/**
 * Drizzle over `@effect/sql-pg`.
 *
 * Queries are Effects that fail with `EffectDrizzleQueryError`, and
 * `transaction` adds `SqlError`; see `./errors.ts`.
 */
export class Database extends Context.Service<
  Database,
  EffectPgDatabase<typeof relations>
>()("@pawtiful/core/Database") {
  /**
   * Builds the database from a deferred connection URL.
   *
   * Nothing connects at construction. The URL resolves and the pool opens on
   * the first query of each execution scope (a Worker request, a test), and
   * the pool closes with that scope.
   */
  static layer<E, R>(
    url: Effect.Effect<Redacted.Redacted, E, R>,
    client: DatabaseClientOptions = {},
  ) {
    return Layer.effect(Database, Postgres(url, { relations, client }));
  }

  /**
   * Builds the database from a Worker's Hyperdrive binding.
   *
   * Hyperdrive pools transactions, so a later statement can reach a backend
   * session that never prepared it; named prepared statements are disabled.
   */
  static layerHyperdrive(hyperdrive: Cloudflare.Hyperdrive.ConnectClient) {
    return Database.layer(hyperdrive.connectionString, { prepare: false });
  }
}
