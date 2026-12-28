import { and, eq, gt, inArray, isNull, notExists } from "drizzle-orm";
import {
  Array,
  DateTime,
  Effect,
  HashSet,
  Layer,
  Option,
  Schema,
} from "effect";

import { isConstraintViolation } from "../../../lib/database/constraints.js";
import {
  PostgresErrorCode,
  type EffectDrizzleQueryError,
} from "../../../lib/database/errors.js";
import { Database } from "../../../lib/database/service.js";
import { Id } from "../../../lib/id/service.js";
import { floorToHalfHour, HalfHourUtcFromString } from "../../../lib/schema.js";
import { EventNotFound } from "../../events/contract/errors.js";
import { EventId } from "../../events/contract/schema.js";
import { eventsTable } from "../../events/contract/sql.js";
import { Events } from "../../events/contract/service.js";
import type { GuestId } from "../../guests/contract/schema.js";
import { guestsTable } from "../../guests/contract/sql.js";
import type { UserId } from "../../users/contract/schema.js";
import { usersTable } from "../../users/contract/sql.js";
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
  Schema.decodeEffect(Schema.Array(EventId))(
    Array.map(rows, (row) => row.eventId),
  );

export const VisitsLayer = Layer.effect(
  Visits,
  Effect.gen(function* () {
    const database = yield* Database;
    const id = yield* Id;
    const events = yield* Events;

    // Lock the owner before Guests or Events, as in Guests.archive and Users.remove.
    const withUserLock = <A, E>(effect: Effect.Effect<A, E>, userId: UserId) =>
      database.transaction(() =>
        Effect.gen(function* () {
          yield* database
            .select({ id: usersTable.id })
            .from(usersTable)
            .where(eq(usersTable.id, userId))
            .for("update");

          return yield* effect;
        }),
      );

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
          );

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

    const editableVisit = Effect.fn("Visits.editableVisit")(function* (
      userId: UserId,
      visitId: VisitId,
      now: DateTime.Utc,
    ) {
      const visit = yield* database.query.visitsTable.findFirst({
        where: { id: visitId, userId },
        with: {
          event: { columns: { startsAt: true } },
          guests: { columns: { id: true }, orderBy: { id: "asc" } },
        },
      });

      if (!visit) {
        return yield* new VisitNotFound({ visitId });
      }

      const startsAt = yield* Schema.decodeEffect(HalfHourUtcFromString)(
        visit.event.startsAt.toISOString(),
      );
      if (DateTime.isLessThan(startsAt, floorToHalfHour(now))) {
        return yield* new VisitAlreadyPassed({ startsAt });
      }

      return visit;
    });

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
          event: { with: { location: true } },
          guests: { columns: { id: true }, orderBy: { id: "asc" } },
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
      },
      withUserLock,
    );

    const joinEvent: Service["joinEvent"] = Effect.fn("Visits.joinEvent")(
      function* (userId, input) {
        const event = yield* events.get(input.eventId);
        const earliest = floorToHalfHour(yield* DateTime.now);

        if (DateTime.isLessThan(event.startsAt, earliest)) {
          return yield* new VisitAlreadyPassed({
            startsAt: event.startsAt,
          });
        }

        yield* assertActiveOwnedGuests(userId, input.guestIds);

        return yield* insertVisit(userId, input.eventId, input.guestIds).pipe(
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
      },
      withUserLock,
    );

    const updateGuests: Service["updateGuests"] = Effect.fn(
      "Visits.updateGuests",
    )(function* (userId, visitId, guestIds) {
      const now = yield* DateTime.now;

      yield* editableVisit(userId, visitId, now);
      yield* assertActiveOwnedGuests(userId, guestIds);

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
        return yield* Effect.die("Visits.updateGuests: update returned no row");
      }

      return yield* fromRow(row.value, guestIds);
    }, withUserLock);

    const reschedule: Service["reschedule"] = Effect.fn("Visits.reschedule")(
      function* (userId, visitId, input) {
        const now = yield* DateTime.now;
        const existing = yield* editableVisit(userId, visitId, now);
        const visit = yield* fromRowWithGuests(existing);

        if (DateTime.isLessThan(input.startsAt, floorToHalfHour(now))) {
          return yield* new VisitAlreadyPassed({
            startsAt: input.startsAt,
          });
        }

        yield* assertActiveOwnedGuests(userId, visit.guestIds);
        const target = yield* events.getOrCreateImplicit(
          input.locationId,
          input.startsAt,
          visit.eventId,
        );

        const row = Array.head(
          yield* database
            .update(visitsTable)
            .set({ eventId: target.id, updatedAt: DateTime.toDateUtc(now) })
            .where(eq(visitsTable.id, visitId))
            .returning()
            .pipe(
              Effect.catchTag(
                "EffectDrizzleQueryError",
                duplicateVisit(target.id, userId),
              ),
            ),
        );

        if (Option.isNone(row)) {
          return yield* Effect.die("Visits.reschedule: update returned no row");
        }

        if (target.id !== visit.eventId) {
          yield* events.cleanupEmptyImplicit([visit.eventId]);
        }

        return yield* fromRow(row.value, visit.guestIds);
      },
      withUserLock,
    );

    const cancel: Service["cancel"] = Effect.fn("Visits.cancel")(function* (
      userId,
      visitId,
    ) {
      const visit = yield* editableVisit(userId, visitId, yield* DateTime.now);

      const eventId = yield* Schema.decodeEffect(EventId)(visit.eventId);
      yield* database.delete(visitsTable).where(eq(visitsTable.id, visitId));

      yield* events.cleanupEmptyImplicit([eventId]);
    }, withUserLock);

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
      const deleted = yield* database
        .delete(visitsTable)
        .where(inArray(visitsTable.id, futureVisitIds(userId, now)))
        .returning({ eventId: visitsTable.eventId });

      const eventIds = yield* eventIdsOf(deleted);
      yield* events.cleanupEmptyImplicit(eventIds);
    }, withUserLock);

    const removeGuestFromFuture: Service["removeGuestFromFuture"] = Effect.fn(
      "Visits.removeGuestFromFuture",
    )(function* (userId, guestId) {
      const now = yield* DateTime.now;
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

      const eventIds = yield* eventIdsOf(emptied);
      yield* events.cleanupEmptyImplicit(eventIds);
    }, withUserLock);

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
