import { asc, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";

import { Database } from "../../../lib/database/service.js";
import { LocationNotFound } from "../contract/errors.js";
import { locationsTable } from "../contract/sql.js";
import { Locations } from "../contract/service.js";
import { fromRow, toInsert } from "./row.js";

/**
 * `Locations` backed by the `locations` table.
 *
 * Reads validate every row through `fromRow`; `upsert` overwrites by id so
 * seeding the same park twice updates it in place instead of duplicating it.
 */
export const LocationsLayer = Layer.effect(
  Locations,
  Effect.gen(function* () {
    const database = yield* Database;

    const get: Locations["Service"]["get"] = Effect.fn("Locations.get")(
      function* (locationId) {
        const rows = yield* database
          .select()
          .from(locationsTable)
          .where(eq(locationsTable.id, locationId))
          .limit(1);

        const row = rows[0];

        if (row === undefined) {
          return yield* new LocationNotFound({ locationId });
        }

        return yield* fromRow(row);
      },
    );

    const list: Locations["Service"]["list"] = Effect.gen(function* () {
      const rows = yield* database
        .select()
        .from(locationsTable)
        .orderBy(asc(locationsTable.title), asc(locationsTable.id));

      return yield* Effect.forEach(rows, (row) => fromRow(row));
    }).pipe(Effect.withSpan("Locations.list"));

    const upsert: Locations["Service"]["upsert"] = Effect.fn(
      "Locations.upsert",
    )(function* (input) {
      const values = yield* toInsert(input);

      const rows = yield* database
        .insert(locationsTable)
        .values(values)
        .onConflictDoUpdate({
          target: locationsTable.id,
          set: {
            title: values.title,
            address: values.address,
            city: values.city,
            region: values.region,
            zip: values.zip,
            country: values.country,
            latitude: values.latitude,
            longitude: values.longitude,
            timezone: values.timezone,
            updatedAt: new Date(),
          },
        })
        .returning();

      const row = rows[0];

      if (row === undefined) {
        return yield* Effect.die(
          `Locations.upsert returned no row for ${input.id}`,
        );
      }

      return yield* fromRow(row);
    });

    return Locations.of({ get, list, upsert });
  }),
);
