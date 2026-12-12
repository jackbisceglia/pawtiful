import { and, asc, count, eq, isNotNull, isNull } from "drizzle-orm";
import { DateTime, Effect, Layer, Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import { Database } from "../../../lib/database/service.js";
import { Id } from "../../../lib/id/service.js";
import { exactOptional } from "../../../lib/utils.js";
import type { UserId } from "../../users/contract/schema.js";
import { usersTable } from "../../users/contract/sql.js";
import { Visits } from "../../visits/contract/service.js";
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
    const visits = yield* Visits;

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
      return yield* database.transaction(() =>
        Effect.gen(function* () {
          // Serializes concurrent creates for one User so the active cap holds.
          yield* database
            .select({ id: usersTable.id })
            .from(usersTable)
            .where(eq(usersTable.id, userId))
            .for("update");

          const [active] = yield* database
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
            name: input.name,
            photo: input.photo,
          });

          const [row] = yield* database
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
      return yield* database.transaction(() =>
        Effect.gen(function* () {
          const ownerScope = and(
            eq(guestsTable.id, guestId),
            eq(guestsTable.userId, userId),
          );

          const [existing] = yield* database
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

          if (input.name === undefined && input.photo === undefined) {
            return yield* fromRow(existing);
          }

          const changes: Partial<typeof guestsTable.$inferInsert> = {
            ...exactOptional(input.name, (name) => ({ name })),
            ...exactOptional(input.photo, (photo) => ({ photo })),
          };

          const [row] = yield* database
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
      return yield* database.transaction(() =>
        Effect.gen(function* () {
          const now = DateTime.toDateUtc(yield* DateTime.now);

          const ownerScope = and(
            eq(guestsTable.id, guestId),
            eq(guestsTable.userId, userId),
          );

          const [existing] = yield* database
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

          const [archived] = yield* database
            .update(guestsTable)
            .set({ archivedAt: now })
            .where(ownerScope)
            .returning();

          if (archived === undefined) {
            return yield* noRowInserted("Guest");
          }

          // Visits for Events that already started are history and stay intact.
          yield* visits.removeGuestFromFuture(userId, guestId);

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
