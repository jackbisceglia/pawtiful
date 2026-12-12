import { Array, Effect, Layer, Option } from "effect";

import { Database } from "../../../lib/database/service.js";
import { LocationNotFound } from "../contract/errors.js";
import { locationsTable } from "../contract/sql.js";
import { Locations } from "../contract/service.js";
import { fromRow, toInsert } from "./row.js";

/**
 * `Locations` backed by the `locations` table. `upsert` overwrites by id, so
 * seeding the same park twice updates it in place.
 */
export const LocationsLayer = Layer.effect(
  Locations,
  Effect.gen(function* () {
    const database = yield* Database;

    const get: Locations["Service"]["get"] = Effect.fn("Locations.get")(
      function* (locationId) {
        const row = yield* database.query.locationsTable.findFirst({
          where: { id: locationId },
        });

        if (!row) {
          return yield* new LocationNotFound({ locationId });
        }

        return yield* fromRow(row);
      },
    );

    const list: Locations["Service"]["list"] = Effect.gen(function* () {
      const rows = yield* database.query.locationsTable.findMany({
        orderBy: { title: "asc", id: "asc" },
      });

      return yield* Effect.forEach(rows, fromRow);
    }).pipe(Effect.withSpan("Locations.list"));

    const upsert: Locations["Service"]["upsert"] = Effect.fn(
      "Locations.upsert",
    )(function* (input) {
      const { id, ...values } = yield* toInsert(input);

      const row = Array.head(
        yield* database
          .insert(locationsTable)
          .values({ id, ...values })
          .onConflictDoUpdate({ target: locationsTable.id, set: values })
          .returning(),
      );

      if (Option.isNone(row)) {
        return yield* Effect.die("Locations.upsert: upsert returned no row");
      }

      return yield* fromRow(row.value);
    });

    return Locations.of({ get, list, upsert });
  }),
);
