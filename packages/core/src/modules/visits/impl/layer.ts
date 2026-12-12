import { and, eq, gt, inArray, isNull, notExists } from "drizzle-orm";
import { Array, DateTime, Effect, Layer, Option } from "effect";

import { isConstraintViolation } from "../../../lib/database/constraints.js";
import {
  PostgresErrorCode,
  type EffectDrizzleQueryError,
} from "../../../lib/database/errors.js";
import { Database } from "../../../lib/database/service.js";
import { Id } from "../../../lib/id/service.js";
import { floorToQuarterHour } from "../../../lib/schema.js";
import { EventNotFound } from "../../events/contract/errors.js";
import { EventId } from "../../events/contract/schema.js";
import { eventsTable } from "../../events/contract/sql.js";
import { Events } from "../../events/contract/service.js";
import type { GuestId } from "../../guests/contract/schema.js";
import { guestsTable } from "../../guests/contract/sql.js";
import type { UserId } from "../../users/contract/schema.js";
import {
  VisitAlreadyExists,
  VisitAlreadyPassed,
  VisitGuestsInvalid,
  VisitNotFound,
} from "../contract/errors.js";
import { VisitId } from "../contract/schema.js";
import { Visits } from "../contract/service.js";
import { visitGuestsTable, visitsTable } from "../contract/sql.js";
import { fromRow } from "./row.js";

/** A User already has a Visit at `eventId` (`visits_event_id_user_id_uidx`). */
const duplicateVisit =
  (eventId: EventId, userId: UserId) => (error: EffectDrizzleQueryError) =>
    isConstraintViolation(
      error,
      PostgresErrorCode.UniqueViolation,
      "visits_event_id_user_id_uidx",
    )
      ? new VisitAlreadyExists({ eventId, userId })
      : error;

/** Deduplicated Event IDs of deleted Visits, for implicit Event cleanup. */
const eventIdsOf = (rows: readonly { readonly eventId: string }[]) =>
  Array.dedupe(rows.map((row) => row.eventId)).map((eventId) =>
    EventId.make(eventId),
  );

export const VisitsLayer = Layer.effect(
  Visits,
  Effect.gen(function* () {
    const database = yield* Database;
    const id = yield* Id;
    const events = yield* Events;

    const assertActiveOwnedGuests = Effect.fn("Visits.assertActiveOwnedGuests")(
      function* (userId: UserId, guestIds: readonly GuestId[]) {
        const rows = yield* database
          .select({ id: guestsTable.id })
          .from(guestsTable)
          .where(
            and(
              inArray(guestsTable.id, [...guestIds]),
              eq(guestsTable.userId, userId),
              isNull(guestsTable.archivedAt),
            ),
          )
          .for("share");

        const found = new Set(rows.map((row) => row.id));
        const invalid = guestIds.filter((guestId) => !found.has(guestId));

        if (invalid.length > 0) {
          return yield* new VisitGuestsInvalid({ guestIds: invalid });
        }
      },
    );

    const insertVisit = Effect.fn("Visits.insert")(function* (
      userId: UserId,
      eventId: EventId,
      guestIds: readonly GuestId[],
    ) {
      const visitId = yield* id.makeFromBrandedSchema(VisitId);

      const row = Array.head(
        yield* database
          .insert(visitsTable)
          .values({ id: visitId, eventId, userId })
          .returning()
          .pipe(Effect.mapError(duplicateVisit(eventId, userId))),
      );

      if (Option.isNone(row)) {
        return yield* Effect.die("Visits.insert: insert returned no row");
      }

      yield* database
        .insert(visitGuestsTable)
        .values(guestIds.map((guestId) => ({ visitId, guestId, userId })));

      return yield* fromRow(row.value, guestIds);
    });

    /** The Visit's Event; the `visits.event_id` foreign key guarantees it exists. */
    const eventOf = (eventId: string) =>
      events
        .get(EventId.make(eventId))
        .pipe(Effect.catchTag("EventNotFound", (error) => Effect.die(error)));

    /** Locks the User's Visit for a write, failing once its slot has passed. */
    const lockEditableVisit = Effect.fn("Visits.lockEditableVisit")(function* (
      userId: UserId,
      visitId: VisitId,
      now: DateTime.Utc,
    ) {
      const visit = Array.head(
        yield* database
          .select()
          .from(visitsTable)
          .where(
            and(eq(visitsTable.id, visitId), eq(visitsTable.userId, userId)),
          )
          .for("update"),
      );

      if (Option.isNone(visit)) {
        return yield* new VisitNotFound({ visitId });
      }

      const { startsAt } = yield* eventOf(visit.value.eventId);

      if (DateTime.isLessThan(startsAt, floorToQuarterHour(now))) {
        return yield* new VisitAlreadyPassed({ startsAt });
      }

      return visit.value;
    });

    const get: Visits["Service"]["get"] = Effect.fn("Visits.get")(
      function* (userId, visitId) {
        const row = yield* database.query.visitsTable.findFirst({
          where: { id: visitId, userId },
          with: { guests: { columns: { id: true }, orderBy: { id: "asc" } } },
        });

        if (!row) {
          return yield* new VisitNotFound({ visitId });
        }

        return yield* fromRow(
          row,
          row.guests.map((guest) => guest.id),
        );
      },
    );

    const listUpcoming: Visits["Service"]["listUpcoming"] = Effect.fn(
      "Visits.listUpcoming",
    )(function* (userId) {
      const earliest = floorToQuarterHour(yield* DateTime.now);

      const rows = yield* database.query.visitsTable.findMany({
        where: {
          userId,
          event: { startsAt: { gte: DateTime.toDateUtc(earliest) } },
        },
        with: {
          event: { columns: { startsAt: true } },
          guests: { columns: { id: true }, orderBy: { id: "asc" } },
        },
      });

      const sorted = rows.toSorted(
        (left, right) =>
          left.event.startsAt.getTime() - right.event.startsAt.getTime() ||
          left.id.localeCompare(right.id),
      );

      return yield* Effect.forEach(sorted, (row) =>
        fromRow(
          row,
          row.guests.map((guest) => guest.id),
        ),
      );
    });

    const schedule: Visits["Service"]["schedule"] = Effect.fn(
      "Visits.schedule",
    )(function* (userId, input) {
      return yield* database.transaction(() =>
        Effect.gen(function* () {
          const earliest = floorToQuarterHour(yield* DateTime.now);

          if (DateTime.isLessThan(input.startsAt, earliest)) {
            return yield* new VisitAlreadyPassed({ startsAt: input.startsAt });
          }

          yield* assertActiveOwnedGuests(userId, input.guestIds);

          const event = yield* events.ensureImplicit(
            input.locationId,
            input.startsAt,
          );

          return yield* insertVisit(userId, event.id, input.guestIds);
        }),
      );
    });

    const joinEvent: Visits["Service"]["joinEvent"] = Effect.fn(
      "Visits.joinEvent",
    )(function* (userId, input) {
      return yield* database.transaction(() =>
        Effect.gen(function* () {
          const event = yield* events.get(input.eventId);
          const earliest = floorToQuarterHour(yield* DateTime.now);

          if (DateTime.isLessThan(event.startsAt, earliest)) {
            return yield* new VisitAlreadyPassed({ startsAt: event.startsAt });
          }

          yield* assertActiveOwnedGuests(userId, input.guestIds);

          // A concurrent cleanup may delete the Event after the read above;
          // the foreign key then rejects the insert.
          return yield* insertVisit(userId, input.eventId, input.guestIds).pipe(
            Effect.mapError((error) =>
              error._tag === "EffectDrizzleQueryError" &&
              isConstraintViolation(
                error,
                PostgresErrorCode.ForeignKeyViolation,
                "visits_event_id_events_id_fkey",
              )
                ? new EventNotFound({ eventId: input.eventId })
                : error,
            ),
          );
        }),
      );
    });

    const updateGuests: Visits["Service"]["updateGuests"] = Effect.fn(
      "Visits.updateGuests",
    )(function* (userId, visitId, guestIds) {
      return yield* database.transaction(() =>
        Effect.gen(function* () {
          const now = yield* DateTime.now;

          // Lock Guests before the Visit, the same order as Guests.archive
          // (guest, then its Visits), so the two cannot deadlock.
          yield* assertActiveOwnedGuests(userId, guestIds);
          yield* lockEditableVisit(userId, visitId, now);

          yield* database
            .delete(visitGuestsTable)
            .where(eq(visitGuestsTable.visitId, visitId));
          yield* database
            .insert(visitGuestsTable)
            .values(guestIds.map((guestId) => ({ visitId, guestId, userId })));

          const row = Array.head(
            yield* database
              .update(visitsTable)
              .set({ updatedAt: DateTime.toDateUtc(now) })
              .where(eq(visitsTable.id, visitId))
              .returning(),
          );

          if (Option.isNone(row)) {
            return yield* Effect.die(
              "Visits.updateGuests: update returned no row",
            );
          }

          return yield* fromRow(row.value, guestIds);
        }),
      );
    });

    const reschedule: Visits["Service"]["reschedule"] = Effect.fn(
      "Visits.reschedule",
    )(function* (userId, visitId, input) {
      return yield* database.transaction(() =>
        Effect.gen(function* () {
          const now = yield* DateTime.now;
          const visit = yield* lockEditableVisit(userId, visitId, now);

          if (DateTime.isLessThan(input.startsAt, floorToQuarterHour(now))) {
            return yield* new VisitAlreadyPassed({ startsAt: input.startsAt });
          }

          const target = yield* events.ensureImplicit(
            input.locationId,
            input.startsAt,
          );

          yield* database
            .update(visitsTable)
            .set({ eventId: target.id, updatedAt: DateTime.toDateUtc(now) })
            .where(eq(visitsTable.id, visitId))
            .pipe(Effect.mapError(duplicateVisit(target.id, userId)));

          if (target.id !== visit.eventId) {
            yield* events.cleanupEmptyImplicit([EventId.make(visit.eventId)]);
          }

          return yield* get(userId, visitId);
        }),
      );
    });

    const cancel: Visits["Service"]["cancel"] = Effect.fn("Visits.cancel")(
      function* (userId, visitId) {
        yield* database.transaction(() =>
          Effect.gen(function* () {
            const visit = yield* lockEditableVisit(
              userId,
              visitId,
              yield* DateTime.now,
            );

            yield* database
              .delete(visitsTable)
              .where(eq(visitsTable.id, visitId));

            yield* events.cleanupEmptyImplicit([EventId.make(visit.eventId)]);
          }),
        );
      },
    );

    /** IDs of the User's Visits whose Event has not started yet. */
    const futureVisitIds = (userId: UserId, now: Date) =>
      database
        .select({ id: visitsTable.id })
        .from(visitsTable)
        .innerJoin(eventsTable, eq(visitsTable.eventId, eventsTable.id))
        .where(
          and(eq(visitsTable.userId, userId), gt(eventsTable.startsAt, now)),
        );

    const cancelFuture: Visits["Service"]["cancelFuture"] = Effect.fn(
      "Visits.cancelFuture",
    )(function* (userId) {
      const now = DateTime.toDateUtc(yield* DateTime.now);

      yield* database.transaction(() =>
        Effect.gen(function* () {
          // `visit_guests` cascade from their Visit.
          const deleted = yield* database
            .delete(visitsTable)
            .where(inArray(visitsTable.id, futureVisitIds(userId, now)))
            .returning({ eventId: visitsTable.eventId });

          yield* events.cleanupEmptyImplicit(eventIdsOf(deleted));
        }),
      );
    });

    const removeGuestFromFuture: Visits["Service"]["removeGuestFromFuture"] =
      Effect.fn("Visits.removeGuestFromFuture")(function* (userId, guestId) {
        const now = DateTime.toDateUtc(yield* DateTime.now);

        yield* database.transaction(() =>
          Effect.gen(function* () {
            const removed = yield* database
              .delete(visitGuestsTable)
              .where(
                and(
                  eq(visitGuestsTable.guestId, guestId),
                  inArray(
                    visitGuestsTable.visitId,
                    futureVisitIds(userId, now),
                  ),
                ),
              )
              .returning({ visitId: visitGuestsTable.visitId });

            if (Array.isReadonlyArrayEmpty(removed)) return;

            const emptied = yield* database
              .delete(visitsTable)
              .where(
                and(
                  inArray(
                    visitsTable.id,
                    removed.map((row) => row.visitId),
                  ),
                  notExists(
                    database
                      .select({ visitId: visitGuestsTable.visitId })
                      .from(visitGuestsTable)
                      .where(eq(visitGuestsTable.visitId, visitsTable.id)),
                  ),
                ),
              )
              .returning({ eventId: visitsTable.eventId });

            yield* events.cleanupEmptyImplicit(eventIdsOf(emptied));
          }),
        );
      });

    return Visits.of({
      get,
      listUpcoming,
      schedule,
      joinEvent,
      updateGuests,
      reschedule,
      cancel,
      cancelFuture,
      removeGuestFromFuture,
    });
  }),
);
