import { fileURLToPath } from "node:url";

import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { migrate } from "drizzle-orm/effect-postgres/migrator";
import { Context, Effect, Layer, Redacted } from "effect";

import { Database } from "./service.js";

const migrationsFolder = fileURLToPath(
  new URL("../../../migrations", import.meta.url),
);

const startPostgres = Effect.acquireRelease(
  Effect.promise(async () => {
    const db = await PGlite.create();
    // Allow new pools to connect while sockets from earlier tests are still closing.
    const server = new PGLiteSocketServer({ db, port: 0, maxConnections: 32 });
    await server.start();
    return { db, server };
  }),
  ({ db, server }) =>
    Effect.promise(async () => {
      await server.stop();
      await db.close();
    }),
);

export class DatabaseTestUrl extends Context.Service<
  DatabaseTestUrl,
  Redacted.Redacted
>()("@pawtiful/core/DatabaseTestUrl") {}

export type DatabaseTestOptions = {
  readonly migrationsFolder?: string;
};

/** Provides an isolated PGlite database with the project migrations applied by default. */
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
        Layer.merge(Layer.succeed(DatabaseTestUrl, url)),
        Layer.tap((context) =>
          migrate(Context.get(context, Database), {
            migrationsFolder: options.migrationsFolder ?? migrationsFolder,
          }).pipe(Effect.scoped, Effect.orDie),
        ),
      );
    }),
  );
