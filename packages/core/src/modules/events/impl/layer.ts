import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import { DateTime, Effect, Layer } from "effect";

import { isConstraintViolation } from "../../../lib/database/constraints.js";
import { PostgresErrorCode } from "../../../lib/database/errors.js";
import { Database } from "../../../lib/database/service.js";
import { Id } from "../../../lib/id/service.js";
import type { QuarterHourUtc } from "../../../lib/schema.js";
import { LocationNotFound } from "../../locations/contract/errors.js";
import type { LocationId } from "../../locations/contract/schema.js";
import { visitsTable } from "../../visits/contract/sql.js";
import { EventNotFound } from "../contract/errors.js";
import { EventId } from "../contract/schema.js";
import type { EventTimeRange } from "../contract/schema.js";
import { Events } from "../contract/service.js";
import { eventsTable } from "../contract/sql.js";
import { fromRow, fromScheduleRow, toInsert } from "./row.js";

/**
 * Builds the public schedule query.
 *
 * Rooting the relational query at the Location keeps the existence check and
 * the whole Event/Visit/User/Guest graph in one statement. This resolves the
 * plan's query-count discrepancy (a separate `Locations.get` would be a second
 * round trip): no row means `LocationNotFound`, otherwise `row.events` is the
 * decoded schedule.
 */
export const scheduleQuery = (
  database: Database["Service"],
  locationId: LocationId,
  range: EventTimeRange,
) =>
  database.query.locationsTable.findFirst({
    where: { id: locationId },
    columns: { id: true },
    with: {
      events: {
        where: {
          startsAt: {
            gte: DateTime.toDate(range.from),
            lt: DateTime.toDate(range.to),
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

export const EventsLayer = Layer.effect(
  Events,
  Effect.gen(function* () {
    const database = yield* Database;
    const id = yield* Id;

    const get = Effect.fn("Events.get")(function* (
      eventId: EventId,
      options?: { readonly lock?: "share" },
    ) {
      const query = database
        .select()
        .from(eventsTable)
        .where(eq(eventsTable.id, eventId))
        .limit(1);
      const rows = yield* options?.lock === "share"
        ? query.for("share")
        : query;

      const row = rows[0];
      if (row === undefined) return yield* new EventNotFound({ eventId });

      return yield* fromRow(row);
    });

    const listByLocation = Effect.fn("Events.listByLocation")(function* (
      locationId: LocationId,
      range: EventTimeRange,
    ) {
      const row = yield* scheduleQuery(database, locationId, range);
      if (row === undefined) return yield* new LocationNotFound({ locationId });

      return yield* Effect.forEach(row.events, fromScheduleRow);
    });

    const ensureImplicit = Effect.fn("Events.ensureImplicit")(function* (
      locationId: LocationId,
      startsAt: QuarterHourUtc,
    ) {
      const eventId = yield* id.makeFromBrandedSchema(EventId);
      const values = yield* toInsert({
        id: eventId,
        _tag: "implicit",
        locationId,
        startsAt,
        details: { _tag: "implicit" },
      });

      yield* database
        .insert(eventsTable)
        .values(values)
        .onConflictDoNothing({
          target: [eventsTable.locationId, eventsTable.startsAt],
          where: sql`${eventsTable._tag} = 'implicit'`,
        })
        .pipe(
          // No separate Location lookup: the FK violation is the existence check.
          Effect.mapError((error) =>
            isConstraintViolation(
              error,
              PostgresErrorCode.ForeignKeyViolation,
              "events_location_id_locations_id_fkey",
            )
              ? new LocationNotFound({ locationId })
              : error,
          ),
        );

      const rows = yield* database
        .select()
        .from(eventsTable)
        .where(
          and(
            eq(eventsTable.locationId, locationId),
            eq(eventsTable.startsAt, values.startsAt),
            eq(eventsTable._tag, "implicit"),
          ),
        )
        .for("share");

      const row = rows[0];
      if (row === undefined) {
        return yield* Effect.die("Implicit Event missing after upsert");
      }

      return yield* fromRow(row);
    });

    const cleanupEmptyImplicit = Effect.fn("Events.cleanupEmptyImplicit")(
      function* (eventIds: readonly EventId[]) {
        if (eventIds.length === 0) return;

        // Lock the candidate implicit Events before evaluating their Visits so
        // a concurrent Visit insert cannot slip in between lock and delete.
        yield* database
          .select({ id: eventsTable.id })
          .from(eventsTable)
          .where(
            and(
              inArray(eventsTable.id, eventIds),
              eq(eventsTable._tag, "implicit"),
            ),
          )
          .for("update");

        yield* database
          .delete(eventsTable)
          .where(
            and(
              inArray(eventsTable.id, eventIds),
              eq(eventsTable._tag, "implicit"),
              notExists(
                database
                  .select({ id: visitsTable.id })
                  .from(visitsTable)
                  .where(eq(visitsTable.eventId, eventsTable.id)),
              ),
            ),
          );
      },
    );

    return Events.of({
      get,
      listByLocation,
      ensureImplicit,
      cleanupEmptyImplicit,
    });
  }),
);
