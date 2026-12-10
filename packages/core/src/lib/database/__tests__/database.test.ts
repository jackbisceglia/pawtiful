import { fileURLToPath } from "node:url";

import { describe, expect, layer } from "@effect/vitest";
import { eq, sql } from "drizzle-orm";
import { text } from "drizzle-orm/pg-core";
import { Effect, Schema } from "effect";

import { postgresTable } from "../drizzle/index.js";
import { Database } from "../service.js";
import { DatabaseTest } from "../testing.js";

// Test-only table. Its DDL in `fixtures/migrations` was generated from this
// definition by `drizzle-kit generate`.
const probeTable = postgresTable("probe", {
  id: text().primaryKey(),
  displayName: text(),
});

const fixtureMigrations = fileURLToPath(
  new URL("fixtures/migrations", import.meta.url),
);

class ProbeAborted extends Schema.TaggedError<
  ProbeAborted,
  { readonly brand: unique symbol }
>()("ProbeAborted", {}) {}

describe("Database", () => {
  layer(DatabaseTest(), { timeout: "30 seconds" })(
    "with the checked-in migrations",
    (it) => {
      it.effect("runs SQL through the Effect driver", () =>
        Effect.gen(function* () {
          const database = yield* Database;
          const result = yield* database.execute<{ one: number }>(
            sql`select 1 as one`,
          );

          expect(result.rows).toEqual([{ one: 1 }]);
        }),
      );
    },
  );

  layer(DatabaseTest({ migrationsFolder: fixtureMigrations }), {
    timeout: "30 seconds",
  })("with fixture migrations", (it) => {
    it.effect("applies migrations and round-trips typed rows", () =>
      Effect.gen(function* () {
        const database = yield* Database;

        yield* database
          .insert(probeTable)
          .values({ id: "committed", displayName: "Ada" });

        const rows = yield* database
          .select()
          .from(probeTable)
          .where(eq(probeTable.id, "committed"));

        expect(rows).toEqual([{ id: "committed", displayName: "Ada" }]);
      }),
    );

    it.effect("rolls back a transaction that fails", () =>
      Effect.gen(function* () {
        const database = yield* Database;

        const error = yield* database
          .transaction((tx) =>
            tx
              .insert(probeTable)
              .values({ id: "rolled-back", displayName: null })
              .pipe(Effect.andThen(new ProbeAborted())),
          )
          .pipe(Effect.flip);

        const rows = yield* database
          .select()
          .from(probeTable)
          .where(eq(probeTable.id, "rolled-back"));

        expect(error).toBeInstanceOf(ProbeAborted);
        expect(rows).toEqual([]);
      }),
    );

    it.effect("fails queries with a typed EffectDrizzleQueryError", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const insert = database
          .insert(probeTable)
          .values({ id: "duplicate", displayName: null });

        yield* insert;
        const error = yield* Effect.flip(insert);

        expect(error._tag).toBe("EffectDrizzleQueryError");
        expect(error.query).toContain('insert into "probe"');
      }),
    );
  });
});
