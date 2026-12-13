import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import { Array, DateTime, Effect, Layer, Option } from "effect";

import { isConstraintViolation } from "../../../lib/database/constraints.js";
import { PostgresErrorCode } from "../../../lib/database/errors.js";
import { Database } from "../../../lib/database/service.js";
import { Id } from "../../../lib/id/service.js";
import { LocationNotFound } from "../../locations/contract/errors.js";
import { visitsTable } from "../../visits/contract/sql.js";
import { EventNotFound } from "../contract/errors.js";
import { EventId } from "../contract/schema.js";
import { Events } from "../contract/service.js";
import { eventsTable } from "../contract/sql.js";
import { fromRow, fromRowsWithVisits, toInsert } from "./row.js";

type Service = Events["Service"];

export const EventsLayer = Layer.effect(
  Events,
  Effect.gen(function* () {
    const database = yield* Database;
    const id = yield* Id;

    const get: Service["get"] = Effect.fn("Events.get")(function* (eventId) {
      const row = yield* database.query.eventsTable.findFirst({
        where: { id: eventId },
      });

      if (!row) {
        return yield* new EventNotFound({ eventId });
      }

      return yield* fromRow(row);
    });

    const listByLocation: Service["listByLocation"] = Effect.fn(
      "Events.listByLocation",
    )(function* (locationId, range) {
      const row = yield* database.query.locationsTable.findFirst({
        where: { id: locationId },
        columns: { id: true },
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

      return yield* fromRowsWithVisits(row.events);
    });

    const getOrCreateImplicit: Service["getOrCreateImplicit"] = Effect.fn(
      "Events.getOrCreateImplicit",
    )(function* (locationId, startsAt) {
      const eventId = yield* id.makeFromBrandedSchema(EventId);
      const values = yield* toInsert({
        id: eventId,
        _tag: "implicit",
        locationId,
        startsAt,
        details: { _tag: "implicit" },
      });

      const inserted = yield* database
        .insert(eventsTable)
        .values(values)
        .onConflictDoNothing({
          target: [eventsTable.locationId, eventsTable.startsAt],
          where: sql`${eventsTable._tag} = 'implicit'`,
        })
        .returning()
        .pipe(
          Effect.catchTag("EffectDrizzleQueryError", (error) =>
            Effect.fail(
              isConstraintViolation(
                error,
                PostgresErrorCode.ForeignKeyViolation,
                "events_location_id_locations_id_fkey",
              )
                ? new LocationNotFound({ locationId })
                : error,
            ),
          ),
        );

      if (Array.isReadonlyArrayNonEmpty(inserted)) {
        return yield* fromRow(inserted[0]);
      }

      const row = Array.head(
        yield* database
          .select()
          .from(eventsTable)
          .where(
            and(
              eq(eventsTable.locationId, locationId),
              eq(eventsTable.startsAt, values.startsAt),
              eq(eventsTable._tag, "implicit"),
            ),
          )
          .for("share"),
      );

      if (Option.isNone(row)) {
        return yield* Effect.die(
          "Events.getOrCreateImplicit: implicit Event missing after insert",
        );
      }

      return yield* fromRow(row.value);
    });

    const cleanupEmptyImplicit: Service["cleanupEmptyImplicit"] = Effect.fn(
      "Events.cleanupEmptyImplicit",
    )(function* (eventIds) {
      if (Array.isReadonlyArrayEmpty(eventIds)) return;

      const candidates = and(
        inArray(eventsTable.id, eventIds),
        eq(eventsTable._tag, "implicit"),
      );

      yield* database.transaction(() =>
        Effect.gen(function* () {
          // Block new Visits until the empty Event check and delete finish.
          yield* database
            .select({ id: eventsTable.id })
            .from(eventsTable)
            .where(candidates)
            .for("update");

          yield* database
            .delete(eventsTable)
            .where(
              and(
                candidates,
                notExists(
                  database
                    .select({ id: visitsTable.id })
                    .from(visitsTable)
                    .where(eq(visitsTable.eventId, eventsTable.id)),
                ),
              ),
            );
        }),
      );
    });

    return Events.of({
      get,
      listByLocation,
      getOrCreateImplicit,
      cleanupEmptyImplicit,
    });
  }),
);
