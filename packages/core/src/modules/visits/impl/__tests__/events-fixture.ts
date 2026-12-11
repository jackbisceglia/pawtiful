/**
 * TEMPORARY test-only Events implementation.
 *
 * The real `modules/events/impl/layer.ts` is written in a parallel thread.
 * These tests only need implicit Event create/cleanup, so this fixture
 * implements exactly those two methods and dies on the read methods. The
 * integrator swaps this file for `EventsLayer` and deletes it.
 */
import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import { DateTime, Effect, Layer, Option, Schema } from "effect";

import {
  constraintViolation,
  PostgresErrorCode,
  type EffectDrizzleQueryError,
} from "../../../../lib/database/errors.js";
import { Database } from "../../../../lib/database/service.js";
import { Id } from "../../../../lib/id/service.js";
import type { QuarterHourUtc } from "../../../../lib/schema.js";
import { Event, EventId } from "../../../events/contract/schema.js";
import { eventsTable } from "../../../events/contract/sql.js";
import { Events } from "../../../events/contract/service.js";
import { LocationNotFound } from "../../../locations/contract/errors.js";
import { visitsTable } from "../../contract/sql.js";

const fromEventRow = (eventRow: typeof eventsTable.$inferSelect) => {
  const encoded: typeof Event.Encoded = {
    id: eventRow.id,
    _tag: eventRow._tag,
    locationId: eventRow.locationId,
    startsAt: eventRow.startsAt.toISOString(),
    details: eventRow.details,
    createdAt: eventRow.createdAt.toISOString(),
    updatedAt: eventRow.updatedAt.toISOString(),
  };

  return Schema.decodeEffect(Event)(encoded);
};

export const EventsFixtureLayer = Layer.effect(
  Events,
  Effect.gen(function* () {
    const database = yield* Database;
    const id = yield* Id;

    const get: Events["Service"]["get"] = () =>
      Effect.die("EventsFixture.get is not implemented");

    const listByLocation: Events["Service"]["listByLocation"] = () =>
      Effect.die("EventsFixture.listByLocation is not implemented");

    const ensureImplicit: Events["Service"]["ensureImplicit"] = Effect.fn(
      "EventsFixture.ensureImplicit",
    )(function* (locationId, startsAt: QuarterHourUtc) {
      const eventId = yield* id.makeFromBrandedSchema(EventId);
      const startsAtDate = DateTime.toDateUtc(startsAt);

      yield* database
        .insert(eventsTable)
        .values({
          id: eventId,
          _tag: "implicit",
          locationId,
          startsAt: startsAtDate,
          details: { _tag: "implicit" },
        })
        .onConflictDoNothing()
        .pipe(
          Effect.catch(
            (
              error,
            ): Effect.Effect<
              never,
              LocationNotFound | EffectDrizzleQueryError
            > =>
              Option.match(constraintViolation(error), {
                onNone: () => Effect.fail(error),
                onSome: (violation) =>
                  violation.code === PostgresErrorCode.ForeignKeyViolation
                    ? Effect.fail(new LocationNotFound({ locationId }))
                    : Effect.fail(error),
              }),
          ),
        );

      const [eventRow] = yield* database
        .select()
        .from(eventsTable)
        .where(
          and(
            eq(eventsTable.locationId, locationId),
            eq(eventsTable.startsAt, startsAtDate),
            eq(eventsTable._tag, "implicit"),
          ),
        )
        .for("share");

      if (eventRow === undefined) {
        return yield* Effect.die(
          "EventsFixture.ensureImplicit: event missing after insert",
        );
      }

      return yield* fromEventRow(eventRow);
    });

    const cleanupEmptyImplicit: Events["Service"]["cleanupEmptyImplicit"] =
      Effect.fn("EventsFixture.cleanupEmptyImplicit")(function* (eventIds) {
        if (eventIds.length === 0) return;

        yield* database.delete(eventsTable).where(
          and(
            inArray(eventsTable.id, [...eventIds]),
            eq(eventsTable._tag, "implicit"),
            notExists(
              database
                .select({ one: sql<number>`1` })
                .from(visitsTable)
                .where(eq(visitsTable.eventId, eventsTable.id)),
            ),
          ),
        );
      });

    return Events.of({
      get,
      listByLocation,
      ensureImplicit,
      cleanupEmptyImplicit,
    });
  }),
);
