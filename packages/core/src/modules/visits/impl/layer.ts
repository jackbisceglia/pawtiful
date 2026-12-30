import { and, eq, gt, inArray, isNull, notExists } from "drizzle-orm";
import { Array, DateTime, Effect, HashSet, Layer, Option } from "effect";

import { isConstraintViolation } from "../../../lib/database/constraints.js";
import {
  PostgresErrorCode,
  type EffectDrizzleQueryError,
} from "../../../lib/database/errors.js";
import { Database } from "../../../lib/database/service.js";
import { Id } from "../../../lib/id/service.js";
import { floorToHalfHour } from "../../../lib/schema.js";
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
import {
  visitGuestsTable,
  visitsTable,
  type VisitRow,
} from "../contract/sql.js";
import { fromRow, fromRowWithGuests, fromRowsWithEvent } from "./row.js";

type Service = Visits["Service"];

const duplicateVisit =
  (eventId: EventId, userId: UserId) => (error: EffectDrizzleQueryError) =>
    Effect.fail(
      isConstraintViolation(
        error,
        PostgresErrorCode.UniqueViolation,
        "visits_event_id_user_id_uidx",
      )
        ? new VisitAlreadyExists({ eventId, userId })
        : error,
    );

const eventIdsOf = (rows: readonly Pick<VisitRow, "eventId">[]) =>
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
              inArray(guestsTable.id, guestIds),
              eq(guestsTable.userId, userId),
              isNull(guestsTable.archivedAt),
            ),
          )
          .for("share");

        const found = HashSet.fromIterable(rows.map((row) => row.id));
        const invalid = guestIds.filter(
          (guestId) => !HashSet.has(found, guestId),
        );

        if (Array.isReadonlyArrayNonEmpty(invalid)) {
          return yield* new VisitGuestsInvalid({ guestIds: invalid });
        }
      },
    );

    const insertVisitGuests = (
      visitId: VisitId,
      userId: UserId,
      guestIds: readonly GuestId[],
    ) =>
      database
        .$with("guests")
        .as(
          database
            .insert(visitGuestsTable)
            .values(guestIds.map((guestId) => ({ visitId, guestId, userId }))),
        );

    const insertVisit = Effect.fn("Visits.insert")(function* (
      userId: UserId,
      eventId: EventId,
      guestIds: readonly GuestId[],
    ) {
      const visitId = yield* id.makeFromBrandedSchema(VisitId);

      const row = Array.head(
        yield* database
          .with(insertVisitGuests(visitId, userId, guestIds))
          .insert(visitsTable)
          .values({ id: visitId, eventId, userId })
          .returning()
          .pipe(
            Effect.catchTag(
              "EffectDrizzleQueryError",
              duplicateVisit(eventId, userId),
            ),
          ),
      );

      if (Option.isNone(row)) {
        return yield* Effect.die("Visits.insert: insert returned no row");
      }

      return yield* fromRow(row.value, guestIds);
    });

    const eventOf = (eventId: string) =>
      events
        .get(EventId.make(eventId))
        .pipe(Effect.catchTag("EventNotFound", Effect.die));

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

      if (DateTime.isLessThan(startsAt, floorToHalfHour(now))) {
        return yield* new VisitAlreadyPassed({ startsAt });
      }

      return visit.value;
    });

    const get: Service["get"] = Effect.fn("Visits.get")(
      function* (userId, visitId) {
        const row = yield* database.query.visitsTable.findFirst({
          where: { id: visitId, userId },
          with: { guests: { columns: { id: true }, orderBy: { id: "asc" } } },
        });

        if (!row) {
          return yield* new VisitNotFound({ visitId });
        }

        return yield* fromRowWithGuests(row);
      },
    );

    const publicGuests = {
      columns: { id: true, name: true, photo: true },
      orderBy: { id: "asc" },
    } as const;

    const listUpcoming: Service["listUpcoming"] = Effect.fn(
      "Visits.listUpcoming",
    )(function* (userId) {
      const earliest = floorToHalfHour(yield* DateTime.now);

      const rows = yield* database.query.visitsTable.findMany({
        where: {
          userId,
          event: { startsAt: { gte: DateTime.toDateUtc(earliest) } },
        },
        with: {
          event: {
            with: {
              location: true,
              visits: {
                where: { userId: { ne: userId } },
                columns: { id: true },
                orderBy: { id: "asc" },
                with: { guests: publicGuests },
              },
            },
          },
          guests: publicGuests,
        },
      });

      const sorted = rows.toSorted(
        (left, right) =>
          left.event.startsAt.getTime() - right.event.startsAt.getTime() ||
          left.id.localeCompare(right.id),
      );

      return yield* fromRowsWithEvent(sorted);
    });

    const schedule: Service["schedule"] = Effect.fn("Visits.schedule")(
      function* (userId, input) {
        return yield* database.transaction(() =>
          Effect.gen(function* () {
            const earliest = floorToHalfHour(yield* DateTime.now);

            if (DateTime.isLessThan(input.startsAt, earliest)) {
              return yield* new VisitAlreadyPassed({
                startsAt: input.startsAt,
              });
            }

            yield* assertActiveOwnedGuests(userId, input.guestIds);

            const event = yield* events.getOrCreateImplicit(
              input.locationId,
              input.startsAt,
            );

            return yield* insertVisit(userId, event.id, input.guestIds);
          }),
        );
      },
    );

    const joinEvent: Service["joinEvent"] = Effect.fn("Visits.joinEvent")(
      function* (userId, input) {
        return yield* database.transaction(() =>
          Effect.gen(function* () {
            const event = yield* events.get(input.eventId);
            const earliest = floorToHalfHour(yield* DateTime.now);

            if (DateTime.isLessThan(event.startsAt, earliest)) {
              return yield* new VisitAlreadyPassed({
                startsAt: event.startsAt,
              });
            }

            yield* assertActiveOwnedGuests(userId, input.guestIds);

            return yield* insertVisit(
              userId,
              input.eventId,
              input.guestIds,
            ).pipe(
              Effect.catchTag("EffectDrizzleQueryError", (error) =>
                Effect.fail(
                  isConstraintViolation(
                    error,
                    PostgresErrorCode.ForeignKeyViolation,
                    "visits_event_id_events_id_fkey",
                  )
                    ? new EventNotFound({ eventId: input.eventId })
                    : error,
                ),
              ),
            );
          }),
        );
      },
    );

    const updateGuests: Service["updateGuests"] = Effect.fn(
      "Visits.updateGuests",
    )(function* (userId, visitId, guestIds) {
      return yield* database.transaction(() =>
        Effect.gen(function* () {
          const now = yield* DateTime.now;

          // Lock Guests before Visits to avoid deadlocks with Guests.archive.
          yield* assertActiveOwnedGuests(userId, guestIds);
          yield* lockEditableVisit(userId, visitId, now);

          yield* database
            .delete(visitGuestsTable)
            .where(eq(visitGuestsTable.visitId, visitId));

          const row = Array.head(
            yield* database
              .with(insertVisitGuests(visitId, userId, guestIds))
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

    const reschedule: Service["reschedule"] = Effect.fn("Visits.reschedule")(
      function* (userId, visitId, input) {
        return yield* database.transaction(() =>
          Effect.gen(function* () {
            const now = yield* DateTime.now;
            const visit = yield* lockEditableVisit(userId, visitId, now);

            if (DateTime.isLessThan(input.startsAt, floorToHalfHour(now))) {
              return yield* new VisitAlreadyPassed({
                startsAt: input.startsAt,
              });
            }

            const target = yield* events.getOrCreateImplicit(
              input.locationId,
              input.startsAt,
            );

            yield* database
              .update(visitsTable)
              .set({ eventId: target.id, updatedAt: DateTime.toDateUtc(now) })
              .where(eq(visitsTable.id, visitId))
              .pipe(
                Effect.catchTag(
                  "EffectDrizzleQueryError",
                  duplicateVisit(target.id, userId),
                ),
              );

            if (target.id !== visit.eventId) {
              yield* events.cleanupEmptyImplicit([EventId.make(visit.eventId)]);
            }

            return yield* get(userId, visitId);
          }),
        );
      },
    );

    const cancel: Service["cancel"] = Effect.fn("Visits.cancel")(
      function* (userId, visitId) {
        return yield* database.transaction(() =>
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

    const futureVisitIds = (userId: UserId, now: DateTime.Utc) =>
      database
        .select({ id: visitsTable.id })
        .from(visitsTable)
        .innerJoin(eventsTable, eq(visitsTable.eventId, eventsTable.id))
        .where(
          and(
            eq(visitsTable.userId, userId),
            gt(eventsTable.startsAt, DateTime.toDateUtc(now)),
          ),
        );

    const cancelFuture: Service["cancelFuture"] = Effect.fn(
      "Visits.cancelFuture",
    )(function* (userId) {
      const now = yield* DateTime.now;

      yield* database.transaction(() =>
        Effect.gen(function* () {
          const deleted = yield* database
            .delete(visitsTable)
            .where(inArray(visitsTable.id, futureVisitIds(userId, now)))
            .returning({ eventId: visitsTable.eventId });

          yield* events.cleanupEmptyImplicit(eventIdsOf(deleted));
        }),
      );
    });

    const removeGuestFromFuture: Service["removeGuestFromFuture"] = Effect.fn(
      "Visits.removeGuestFromFuture",
    )(function* (userId, guestId) {
      const now = yield* DateTime.now;

      yield* database.transaction(() =>
        Effect.gen(function* () {
          const removed = yield* database
            .delete(visitGuestsTable)
            .where(
              and(
                eq(visitGuestsTable.guestId, guestId),
                inArray(visitGuestsTable.visitId, futureVisitIds(userId, now)),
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
