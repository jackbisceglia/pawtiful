import { Array, Effect, Layer, Option, Struct } from "effect";

import { Database } from "../../../lib/database/service.js";
import { LocationNotFound } from "../contract/errors.js";
import { locationsTable } from "../contract/sql.js";
import { Locations } from "../contract/service.js";
import { fromRow, fromRows, toInsert } from "./row.js";

export const LocationsLayer = Layer.effect(
  Locations,
  Effect.gen(function* () {
    const database = yield* Database;

    type Get = Locations["Service"]["get"];
    const get: Get = Effect.fn("Locations.get")(function* (locationId) {
      const row = yield* database.query.locationsTable.findFirst({
        where: { id: locationId },
      });

      if (!row) {
        return yield* new LocationNotFound({ locationId });
      }

      return yield* fromRow(row);
    });

    type List = Locations["Service"]["list"];
    const list: List = Effect.gen(function* () {
      const rows = yield* database.query.locationsTable.findMany({
        orderBy: { title: "asc", id: "asc" },
      });

      return yield* fromRows(rows);
    }).pipe(Effect.withSpan("Locations.list"));

    type Upsert = Locations["Service"]["upsert"];
    const upsert: Upsert = Effect.fn("Locations.upsert")(function* (input) {
      const values = yield* toInsert(input);

      const row = Array.head(
        yield* database
          .insert(locationsTable)
          .values(values)
          .onConflictDoUpdate({
            target: locationsTable.id,
            set: Struct.omit(values, ["id"]),
          })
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
