import { and, eq, exists, sql } from "drizzle-orm";
import { Array, DateTime, Effect, Layer, Match, Option, Struct } from "effect";

import { isConstraintViolation } from "../../../lib/database/constraints.js";
import { PostgresErrorCode } from "../../../lib/database/errors.js";
import { Database } from "../../../lib/database/service.js";
import type { UserId } from "../../users/contract/schema.js";
import { LocationNotFound } from "../contract/errors.js";
import { locationsTable, savedLocationsTable } from "../contract/sql.js";
import { Locations } from "../contract/service.js";
import {
  fromRow,
  fromRows,
  fromRowWithSchedule,
  fromRowWithViewer,
  toInsert,
} from "./row.js";

type Service = Locations["Service"];

export const LocationsLayer = Layer.effect(
  Locations,
  Effect.gen(function* () {
    const database = yield* Database;

    const viewerFields = (viewerId: Option.Option<UserId>) => ({
      saved: (location: typeof locationsTable) => {
        if (Option.isNone(viewerId)) return sql<boolean>`false`;

        return exists(
          database
            .select({ locationId: savedLocationsTable.locationId })
            .from(savedLocationsTable)
            .where(
              and(
                eq(savedLocationsTable.userId, viewerId.value),
                eq(savedLocationsTable.locationId, location.id),
              ),
            ),
        ).mapWith(Boolean);
      },
    });

    const get: Service["get"] = Effect.fn("Locations.get")(
      function* (locationId, viewerId) {
        const row = yield* database.query.locationsTable.findFirst({
          where: { id: locationId },
          extras: viewerFields(viewerId),
        });

        if (!row) {
          return yield* new LocationNotFound({ locationId });
        }

        return yield* fromRowWithViewer(row, viewerId);
      },
    );

    const getWithSchedule: Service["getWithSchedule"] = Effect.fn(
      "Locations.getWithSchedule",
    )(function* (locationId, day) {
      const date = yield* Option.match(Option.fromUndefinedOr(day), {
        onNone: () =>
          Effect.map(
            DateTime.now,
            (now) =>
              sql`(${DateTime.formatIso(now)}::timestamptz at time zone "timezone")::date`,
          ),
        onSome: (day) => Effect.succeed(sql`${day}::date`),
      });
      const from = sql`${date}::timestamp at time zone "timezone"`;
      const to = sql`(${date} + 1)::timestamp at time zone "timezone"`;

      const row = yield* database.query.locationsTable.findFirst({
        where: { id: locationId },
        with: {
          events: {
            where: {
              AND: [
                { RAW: (event, { gte }) => gte(event.startsAt, from) },
                { RAW: (event, { lt }) => lt(event.startsAt, to) },
              ],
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

    const list: Service["list"] = Effect.fn("Locations.list")(
      function* (viewerId) {
        const rows = yield* database.query.locationsTable.findMany({
          extras: viewerFields(viewerId),
          orderBy: { title: "asc", id: "asc" },
        });

        return yield* Effect.forEach(rows, (row) =>
          fromRowWithViewer(row, viewerId),
        );
      },
    );

    const listSaved: Service["listSaved"] = Effect.fn("Locations.listSaved")(
      function* (userId) {
        const rows = yield* database.query.locationsTable.findMany({
          where: { savedBy: { id: userId } },
          orderBy: { title: "asc", id: "asc" },
        });

        return yield* fromRows(rows);
      },
    );

    const save: Service["save"] = Effect.fn("Locations.save")(
      function* (userId, locationId) {
        yield* database
          .insert(savedLocationsTable)
          .values({ userId, locationId })
          .onConflictDoNothing();
      },
      (effect, _, locationId) =>
        Effect.mapError(effect, (error) =>
          Match.value(error).pipe(
            Match.when(
              (cause) =>
                isConstraintViolation(
                  cause,
                  PostgresErrorCode.ForeignKeyViolation,
                  "saved_locations_location_id_locations_id_fkey",
                ),
              () => new LocationNotFound({ locationId }),
            ),
            Match.orElse(() => error),
          ),
        ),
    );

    const unsave: Service["unsave"] = Effect.fn("Locations.unsave")(
      function* (userId, locationId) {
        yield* database
          .delete(savedLocationsTable)
          .where(
            and(
              eq(savedLocationsTable.userId, userId),
              eq(savedLocationsTable.locationId, locationId),
            ),
          );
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

    return Locations.of({
      get,
      getWithSchedule,
      list,
      listSaved,
      save,
      unsave,
      upsert,
    });
  }),
);
