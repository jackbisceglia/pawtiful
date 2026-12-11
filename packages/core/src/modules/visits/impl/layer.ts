import { and, eq, inArray, isNull } from "drizzle-orm";
import { DateTime, Effect, Layer } from "effect";

import {
  isConstraintViolation,
  PostgresErrorCode,
  type EffectDrizzleQueryError,
} from "../../../lib/database/errors.js";
import { Database } from "../../../lib/database/service.js";
import { Id } from "../../../lib/id/service.js";
import {
  floorToQuarterHour,
  type QuarterHourUtc,
} from "../../../lib/schema.js";
import { EventNotFound } from "../../events/contract/errors.js";
import type { EventId } from "../../events/contract/schema.js";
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
import {
  type JoinEventInput,
  type RescheduleVisitInput,
  type ScheduleVisitInput,
  VisitId,
} from "../contract/schema.js";
import { Visits } from "../contract/service.js";
import { visitGuestsTable, visitsTable } from "../contract/sql.js";
import { fromRow } from "./row.js";

const VISIT_EVENT_USER_UNIQUE = "visits_event_id_user_id_uidx";

export const VisitsLayer = Layer.effect(
  Visits,
  Effect.gen(function* () {
    const database = yield* Database;
    const id = yield* Id;
    const events = yield* Events;

    type Transaction = Parameters<
      Parameters<typeof database.transaction>[0]
    >[0];

    type Querier = Transaction | typeof database;

    const assertActiveOwnedGuests = Effect.fn("Visits.assertActiveOwnedGuests")(
      function* (
        tx: Transaction,
        userId: UserId,
        guestIds: readonly GuestId[],
      ) {
        const rows = yield* tx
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
      tx: Transaction,
      userId: UserId,
      eventId: EventId,
      guestIds: readonly GuestId[],
    ) {
      const visitId = yield* id.makeFromBrandedSchema(VisitId);

      const [visitRow] = yield* tx
        .insert(visitsTable)
        .values({ id: visitId, eventId, userId })
        .returning()
        .pipe(
          Effect.catch(
            (
              error,
            ): Effect.Effect<
              never,
              VisitAlreadyExists | EffectDrizzleQueryError
            > =>
              isConstraintViolation(
                error,
                PostgresErrorCode.UniqueViolation,
                VISIT_EVENT_USER_UNIQUE,
              )
                ? Effect.fail(new VisitAlreadyExists({ eventId, userId }))
                : Effect.fail(error),
          ),
        );

      if (visitRow === undefined) {
        return yield* Effect.die("Visits.insert: insert returned no row");
      }

      yield* tx
        .insert(visitGuestsTable)
        .values(guestIds.map((guestId) => ({ visitId, guestId, userId })));

      return yield* fromRow(visitRow, guestIds);
    });

    /** Bumps `updatedAt` on the Visit while moving it to `eventId`. */
    const moveVisit = Effect.fn("Visits.moveVisit")(function* (
      tx: Transaction,
      userId: UserId,
      visitId: VisitId,
      eventId: EventId,
      updatedAt: Date,
    ) {
      const [visitRow] = yield* tx
        .update(visitsTable)
        .set({ eventId, updatedAt })
        .where(and(eq(visitsTable.id, visitId), eq(visitsTable.userId, userId)))
        .returning()
        .pipe(
          Effect.catch(
            (
              error,
            ): Effect.Effect<
              never,
              VisitAlreadyExists | EffectDrizzleQueryError
            > =>
              isConstraintViolation(
                error,
                PostgresErrorCode.UniqueViolation,
                VISIT_EVENT_USER_UNIQUE,
              )
                ? Effect.fail(new VisitAlreadyExists({ eventId, userId }))
                : Effect.fail(error),
          ),
        );

      if (visitRow === undefined) {
        return yield* Effect.die("Visits.moveVisit: update returned no row");
      }

      return visitRow;
    });

    const readGuestIds = Effect.fn("Visits.readGuestIds")(function* (
      tx: Querier,
      visitId: VisitId,
    ) {
      const rows = yield* tx
        .select({ id: visitGuestsTable.guestId })
        .from(visitGuestsTable)
        .where(eq(visitGuestsTable.visitId, visitId))
        .orderBy(visitGuestsTable.guestId);

      return rows.map((row) => row.id);
    });

    const readEventStartsAt = Effect.fn("Visits.readEventStartsAt")(function* (
      tx: Transaction,
      eventId: string,
    ) {
      const [eventRow] = yield* tx
        .select({ startsAt: eventsTable.startsAt })
        .from(eventsTable)
        .where(eq(eventsTable.id, eventId));

      if (eventRow === undefined) {
        return yield* Effect.die(
          `Visits: event ${eventId} referenced by a visit is missing`,
        );
      }

      return DateTime.fromDateUnsafe(eventRow.startsAt);
    });

    const hasPassed = (startsAt: QuarterHourUtc, earliest: DateTime.Utc) =>
      DateTime.toEpochMillis(startsAt) < DateTime.toEpochMillis(earliest);

    const get = Effect.fn("Visits.get")(function* (
      userId: UserId,
      visitId: VisitId,
    ) {
      const [visitRow] = yield* database
        .select()
        .from(visitsTable)
        .where(
          and(eq(visitsTable.id, visitId), eq(visitsTable.userId, userId)),
        );

      if (visitRow === undefined) {
        return yield* new VisitNotFound({ visitId });
      }

      const guestIds = yield* readGuestIds(database, visitId);

      return yield* fromRow(visitRow, guestIds);
    });

    const listUpcoming = Effect.fn("Visits.listUpcoming")(function* (
      userId: UserId,
    ) {
      const earliest = floorToQuarterHour(yield* DateTime.now);

      const rows = yield* database.query.visitsTable.findMany({
        where: {
          userId,
          event: { startsAt: { gte: DateTime.toDateUtc(earliest) } },
        },
        with: {
          event: { columns: { startsAt: true } },
          guests: { columns: { id: true } },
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
          row.guests
            .map((guest) => guest.id)
            .toSorted((left, right) => left.localeCompare(right)),
        ),
      );
    });

    const schedule = Effect.fn("Visits.schedule")(function* (
      userId: UserId,
      input: ScheduleVisitInput,
    ) {
      return yield* database.transaction((tx) =>
        Effect.gen(function* () {
          const earliest = floorToQuarterHour(yield* DateTime.now);

          if (hasPassed(input.startsAt, earliest)) {
            return yield* new VisitAlreadyPassed({
              startsAt: input.startsAt,
            });
          }

          yield* assertActiveOwnedGuests(tx, userId, input.guestIds);

          const event = yield* events.ensureImplicit(
            input.locationId,
            input.startsAt,
          );

          return yield* insertVisit(tx, userId, event.id, input.guestIds);
        }),
      );
    });

    const joinEvent = Effect.fn("Visits.joinEvent")(function* (
      userId: UserId,
      input: JoinEventInput,
    ) {
      return yield* database.transaction((tx) =>
        Effect.gen(function* () {
          const [eventRow] = yield* tx
            .select({ startsAt: eventsTable.startsAt })
            .from(eventsTable)
            .where(eq(eventsTable.id, input.eventId))
            .for("share");

          if (eventRow === undefined) {
            return yield* new EventNotFound({ eventId: input.eventId });
          }

          const startsAt = DateTime.fromDateUnsafe(eventRow.startsAt);
          const earliest = floorToQuarterHour(yield* DateTime.now);

          if (hasPassed(startsAt, earliest)) {
            return yield* new VisitAlreadyPassed({ startsAt });
          }

          yield* assertActiveOwnedGuests(tx, userId, input.guestIds);

          return yield* insertVisit(tx, userId, input.eventId, input.guestIds);
        }),
      );
    });

    const updateGuests = Effect.fn("Visits.updateGuests")(function* (
      userId: UserId,
      visitId: VisitId,
      guestIds: readonly GuestId[],
    ) {
      return yield* database.transaction((tx) =>
        Effect.gen(function* () {
          const now = yield* DateTime.now;

          const [visitRow] = yield* tx
            .select()
            .from(visitsTable)
            .where(
              and(eq(visitsTable.id, visitId), eq(visitsTable.userId, userId)),
            )
            .for("update");

          if (visitRow === undefined) {
            return yield* new VisitNotFound({ visitId });
          }

          const startsAt = yield* readEventStartsAt(tx, visitRow.eventId);

          if (hasPassed(startsAt, floorToQuarterHour(now))) {
            return yield* new VisitAlreadyPassed({ startsAt });
          }

          yield* assertActiveOwnedGuests(tx, userId, guestIds);

          yield* tx
            .delete(visitGuestsTable)
            .where(eq(visitGuestsTable.visitId, visitId));
          yield* tx
            .insert(visitGuestsTable)
            .values(guestIds.map((guestId) => ({ visitId, guestId, userId })));

          const [updatedRow] = yield* tx
            .update(visitsTable)
            .set({ updatedAt: DateTime.toDateUtc(now) })
            .where(eq(visitsTable.id, visitId))
            .returning();

          if (updatedRow === undefined) {
            return yield* Effect.die(
              "Visits.updateGuests: update returned no row",
            );
          }

          return yield* fromRow(updatedRow, guestIds);
        }),
      );
    });

    const reschedule = Effect.fn("Visits.reschedule")(function* (
      userId: UserId,
      visitId: VisitId,
      input: RescheduleVisitInput,
    ) {
      return yield* database.transaction((tx) =>
        Effect.gen(function* () {
          const now = yield* DateTime.now;

          const [visitRow] = yield* tx
            .select()
            .from(visitsTable)
            .where(
              and(eq(visitsTable.id, visitId), eq(visitsTable.userId, userId)),
            )
            .for("update");

          if (visitRow === undefined) {
            return yield* new VisitNotFound({ visitId });
          }

          const earliest = floorToQuarterHour(now);
          const currentStartsAt = yield* readEventStartsAt(
            tx,
            visitRow.eventId,
          );

          if (hasPassed(currentStartsAt, earliest)) {
            return yield* new VisitAlreadyPassed({
              startsAt: currentStartsAt,
            });
          }

          if (hasPassed(input.startsAt, earliest)) {
            return yield* new VisitAlreadyPassed({
              startsAt: input.startsAt,
            });
          }

          const targetEvent = yield* events.ensureImplicit(
            input.locationId,
            input.startsAt,
          );

          const updatedRow = yield* moveVisit(
            tx,
            userId,
            visitId,
            targetEvent.id,
            DateTime.toDateUtc(now),
          );

          if (targetEvent.id !== visitRow.eventId) {
            yield* events.cleanupEmptyImplicit([visitRow.eventId as EventId]);
          }

          const guestIds = yield* readGuestIds(tx, visitId);

          return yield* fromRow(updatedRow, guestIds);
        }),
      );
    });

    const cancel = Effect.fn("Visits.cancel")(function* (
      userId: UserId,
      visitId: VisitId,
    ) {
      yield* database.transaction((tx) =>
        Effect.gen(function* () {
          const [visitRow] = yield* tx
            .select()
            .from(visitsTable)
            .where(
              and(eq(visitsTable.id, visitId), eq(visitsTable.userId, userId)),
            )
            .for("update");

          if (visitRow === undefined) {
            return yield* new VisitNotFound({ visitId });
          }

          const startsAt = yield* readEventStartsAt(tx, visitRow.eventId);

          if (hasPassed(startsAt, floorToQuarterHour(yield* DateTime.now))) {
            return yield* new VisitAlreadyPassed({ startsAt });
          }

          yield* tx.delete(visitsTable).where(eq(visitsTable.id, visitId));

          yield* events.cleanupEmptyImplicit([visitRow.eventId as EventId]);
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
    });
  }),
);
