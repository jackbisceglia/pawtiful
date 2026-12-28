import { Array, DateTime, Effect, Layer, Option, Struct } from "effect";

import { Database } from "../../../lib/database/service.js";
import { DisplayId } from "../../../lib/display-id/service.js";
import { LocationNotFound } from "../contract/errors.js";
import { LocationId } from "../contract/schema.js";
import { locationsTable } from "../contract/sql.js";
import { Locations } from "../contract/service.js";
import { fromRow, fromRows, fromRowWithSchedule, toInsert } from "./row.js";

type Service = Locations["Service"];

export const LocationsLayer = Layer.effect(
  Locations,
  Effect.gen(function* () {
    const database = yield* Database;
    const displayId = yield* DisplayId;

    const get: Service["get"] = Effect.fn("Locations.get")(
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

    const getWithSchedule: Service["getWithSchedule"] = Effect.fn(
      "Locations.getWithSchedule",
    )(function* (locationId, range) {
      const row = yield* database.query.locationsTable.findFirst({
        where: { id: locationId },
        with: {
          events: {
            where: {
              startsAt: {
                gte: DateTime.toDateUtc(range.from),
                lt: DateTime.toDateUtc(range.to),
              },
            },
            orderBy: { startsAt: "asc", id: "asc" },
            with: {
              visits: {
                orderBy: { createdAt: "asc", id: "asc" },
                with: {
                  user: { columns: { id: true, name: true, image: true } },
                  guests: {
                    columns: { id: true, name: true, photo: true },
                    orderBy: { createdAt: "asc", id: "asc" },
                  },
                },
              },
            },
          },
        },
      });

      if (!row) {
        return yield* new LocationNotFound({ locationId });
      }

      return yield* fromRowWithSchedule(row);
    });

    const list: Service["list"] = Effect.fn("Locations.list")(function* () {
      const rows = yield* database.query.locationsTable.findMany({
        orderBy: { title: "asc", id: "asc" },
      });

      return yield* fromRows(rows);
    });

    const create: Service["create"] = Effect.fn("Locations.create")(
      function* (input) {
        const values = yield* toInsert({
          ...input,
          id: yield* displayId.makeFromBrandedSchema(LocationId),
        });
        const [row] = yield* database
          .insert(locationsTable)
          .values(values)
          .returning();
        if (!row) {
          return yield* Effect.die("Locations.create: insert returned no row");
        }
        return yield* fromRow(row);
      },
    );

    const upsert: Service["upsert"] = Effect.fn("Locations.upsert")(
      function* (input) {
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
      },
    );

    return Locations.of({ get, getWithSchedule, list, create, upsert });
  }),
);
