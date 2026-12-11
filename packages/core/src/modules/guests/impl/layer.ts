import {
  and,
  asc,
  count,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  notExists,
} from "drizzle-orm";
import { DateTime, Effect, Layer, Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import { Database } from "../../../lib/database/service.js";
import { Id } from "../../../lib/id/service.js";
import { exactOptional } from "../../../lib/utils.js";
import { EventId } from "../../events/contract/schema.js";
import { eventsTable } from "../../events/contract/sql.js";
import { Events } from "../../events/contract/service.js";
import type { UserId } from "../../users/contract/schema.js";
import { usersTable } from "../../users/contract/sql.js";
import { visitGuestsTable, visitsTable } from "../../visits/contract/sql.js";
import {
  GuestArchived,
  GuestLimitReached,
  GuestNotFound,
} from "../contract/errors.js";
import {
  CreateGuestInput,
  GuestId,
  type Guest,
  MAX_ACTIVE_GUESTS_PER_USER,
  UpdateGuestInput,
} from "../contract/schema.js";
import { guestsTable } from "../contract/sql.js";
import { Guests } from "../contract/service.js";
import { fromRow, toInsert } from "./row.js";

const noRowInserted = (table: string) =>
  Effect.die(new Error(`${table} insert returned no row`));

export const GuestsLayer = Layer.effect(
  Guests,
  Effect.gen(function* () {
    const database = yield* Database;
    const id = yield* Id;
    const events = yield* Events;

    /** Owner-scoped list query shared by `listActive` and `listArchived`. */
    const listByArchiveState = (
      userId: UserId,
      archived: boolean,
    ): Effect.Effect<readonly Guest[], DatabaseError | Schema.SchemaError> =>
      Effect.gen(function* () {
        const rows = yield* database
          .select()
          .from(guestsTable)
          .where(
            and(
              eq(guestsTable.userId, userId),
              archived
                ? isNotNull(guestsTable.archivedAt)
                : isNull(guestsTable.archivedAt),
            ),
          )
          .orderBy(asc(guestsTable.createdAt), asc(guestsTable.id));

        return yield* Effect.forEach(rows, fromRow);
      });

    const listActive = Effect.fn("Guests.listActive")((userId: UserId) =>
      listByArchiveState(userId, false),
    );

    const listArchived = Effect.fn("Guests.listArchived")((userId: UserId) =>
      listByArchiveState(userId, true),
    );

    const create = Effect.fn("Guests.create")(function* (
      userId: UserId,
      input: CreateGuestInput,
    ) {
      const decoded = yield* Schema.decodeEffect(CreateGuestInput)(input);

      return yield* database.transaction((tx) =>
        Effect.gen(function* () {
          // Serializes concurrent creates for one User so the active cap holds.
          yield* tx
            .select({ id: usersTable.id })
            .from(usersTable)
            .where(eq(usersTable.id, userId))
            .for("update");

          const [active] = yield* tx
            .select({ value: count() })
            .from(guestsTable)
            .where(
              and(
                eq(guestsTable.userId, userId),
                isNull(guestsTable.archivedAt),
              ),
            );

          if ((active?.value ?? 0) >= MAX_ACTIVE_GUESTS_PER_USER) {
            return yield* new GuestLimitReached({
              limit: MAX_ACTIVE_GUESTS_PER_USER,
            });
          }

          const guestId = yield* id.makeFromBrandedSchema(GuestId);
          const insert = yield* toInsert({
            id: guestId,
            userId,
            name: decoded.name,
            photo: decoded.photo,
          });

          const [row] = yield* tx
            .insert(guestsTable)
            .values(insert)
            .returning();

          if (row === undefined) {
            return yield* noRowInserted("Guest");
          }

          return yield* fromRow(row);
        }),
      );
    });

    const update = Effect.fn("Guests.update")(function* (
      userId: UserId,
      guestId: GuestId,
      input: UpdateGuestInput,
    ) {
      const decoded = yield* Schema.decodeEffect(UpdateGuestInput)(input);

      return yield* database.transaction((tx) =>
        Effect.gen(function* () {
          const ownerScope = and(
            eq(guestsTable.id, guestId),
            eq(guestsTable.userId, userId),
          );

          const [existing] = yield* tx
            .select()
            .from(guestsTable)
            .where(ownerScope)
            .for("update");

          if (existing === undefined) {
            return yield* new GuestNotFound({ guestId });
          }

          if (existing.archivedAt !== null) {
            return yield* new GuestArchived({ guestId });
          }

          if (decoded.name === undefined && decoded.photo === undefined) {
            return yield* fromRow(existing);
          }

          const changes: Partial<typeof guestsTable.$inferInsert> = {
            ...exactOptional(decoded.name, (name) => ({ name })),
            ...exactOptional(decoded.photo, (photo) => ({ photo })),
          };

          const [row] = yield* tx
            .update(guestsTable)
            .set(changes)
            .where(ownerScope)
            .returning();

          if (row === undefined) {
            return yield* noRowInserted("Guest");
          }

          return yield* fromRow(row);
        }),
      );
    });

    const archive = Effect.fn("Guests.archive")(function* (
      userId: UserId,
      guestId: GuestId,
    ) {
      return yield* database.transaction((tx) =>
        Effect.gen(function* () {
          const now = DateTime.toDateUtc(yield* DateTime.now);

          const ownerScope = and(
            eq(guestsTable.id, guestId),
            eq(guestsTable.userId, userId),
          );

          const [existing] = yield* tx
            .select()
            .from(guestsTable)
            .where(ownerScope)
            .for("update");

          if (existing === undefined) {
            return yield* new GuestNotFound({ guestId });
          }

          // Idempotent: keep the original `archivedAt`.
          if (existing.archivedAt !== null) {
            return yield* fromRow(existing);
          }

          const [archived] = yield* tx
            .update(guestsTable)
            .set({ archivedAt: now })
            .where(ownerScope)
            .returning();

          if (archived === undefined) {
            return yield* noRowInserted("Guest");
          }

          // Visits for Events that already started are history and stay intact.
          const futureVisits = yield* tx
            .select({ visitId: visitsTable.id })
            .from(visitGuestsTable)
            .innerJoin(
              visitsTable,
              eq(visitGuestsTable.visitId, visitsTable.id),
            )
            .innerJoin(eventsTable, eq(visitsTable.eventId, eventsTable.id))
            .where(
              and(
                eq(visitGuestsTable.guestId, guestId),
                gt(eventsTable.startsAt, now),
              ),
            );

          const emptiedEventIds = new Set<EventId>();
          const futureVisitIds = futureVisits.map(({ visitId }) => visitId);

          if (futureVisitIds.length > 0) {
            yield* tx
              .delete(visitGuestsTable)
              .where(
                and(
                  eq(visitGuestsTable.guestId, guestId),
                  inArray(visitGuestsTable.visitId, futureVisitIds),
                ),
              );

            const emptiedVisits = yield* tx
              .delete(visitsTable)
              .where(
                and(
                  inArray(visitsTable.id, futureVisitIds),
                  notExists(
                    tx
                      .select({ visitId: visitGuestsTable.visitId })
                      .from(visitGuestsTable)
                      .where(eq(visitGuestsTable.visitId, visitsTable.id)),
                  ),
                ),
              )
              .returning({ eventId: visitsTable.eventId });

            for (const { eventId } of emptiedVisits) {
              emptiedEventIds.add(EventId.make(eventId));
            }
          }

          yield* events.cleanupEmptyImplicit([...emptiedEventIds]);

          return yield* fromRow(archived);
        }),
      );
    });

    return Guests.of({
      listActive,
      listArchived,
      create,
      update,
      archive,
    });
  }),
);
