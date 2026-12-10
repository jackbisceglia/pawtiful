import { fileURLToPath } from "node:url";

import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { migrate } from "drizzle-orm/effect-postgres/migrator";
import { Context, Effect, Layer, Redacted } from "effect";

import { Database } from "./service.js";

/** The checked-in migrations, resolved from `src/` or `dist/`. */
const migrationsFolder = fileURLToPath(
  new URL("../../../migrations", import.meta.url),
);

/**
 * In-memory PostgreSQL (PGlite) served over the Postgres wire protocol, so
 * tests use the same `@effect/sql-pg` driver as production.
 */
const startPostgres = Effect.acquireRelease(
  Effect.promise(async () => {
    const db = await PGlite.create();
    // Room for a closing pool and the next one to overlap.
    const server = new PGLiteSocketServer({ db, port: 0, maxConnections: 4 });
    await server.start();
    return { db, server };
  }),
  ({ db, server }) =>
    Effect.promise(async () => {
      await server.stop();
      await db.close();
    }),
);

export type DatabaseTestOptions = {
  /** Migrations to apply. Defaults to `packages/core/migrations`. */
  readonly migrationsFolder?: string;
};

/**
 * A `Database` backed by a fresh in-memory PostgreSQL with migrations applied.
 *
 * Built through `Database.layer` with the Hyperdrive client settings, so it
 * exercises the production layer. Each pool holds one connection because
 * PGlite is a single session.
 */
export const DatabaseTest = (options: DatabaseTestOptions = {}) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const { server } = yield* startPostgres;
      const url = Redacted.make(
        `postgresql://postgres:postgres@${server.getServerConn()}/postgres`,
      );

      return Database.layer(Effect.succeed(url), {
        prepare: false,
        maxConnections: 1,
      }).pipe(
        Layer.tap((context) =>
          migrate(Context.get(context, Database), {
            migrationsFolder: options.migrationsFolder ?? migrationsFolder,
          }).pipe(Effect.scoped, Effect.orDie),
        ),
      );
    }),
  );
