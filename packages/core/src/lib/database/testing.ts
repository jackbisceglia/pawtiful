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
  readonly migrationsFolder?: string;
};

export const DatabaseTest = (options: DatabaseTestOptions = {}) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const { server } = yield* startPostgres;
      const url = Redacted.make(
        `postgresql://postgres:postgres@${server.getServerConn()}/postgres`,
      );

      return Database.layer(Effect.succeed(url), {
        prepare: false,
        // PGlite supports one session per database.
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
