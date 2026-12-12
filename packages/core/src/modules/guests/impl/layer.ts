import { and, asc, count, eq, isNotNull, isNull } from "drizzle-orm";
import { Array, DateTime, Effect, Layer, Option } from "effect";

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
import { GuestId, MAX_ACTIVE_GUESTS_PER_USER } from "../contract/schema.js";
import { guestsTable } from "../contract/sql.js";
import { Guests } from "../contract/service.js";
import { fromRow, toInsert } from "./row.js";

export const GuestsLayer = Layer.effect(
  Guests,
  Effect.gen(function* () {
    const database = yield* Database;
    const id = yield* Id;
    const visits = yield* Visits;

    /** Owner-scoped list query shared by `listActive` and `listArchived`. */
    const listByArchiveState = Effect.fn(function* (
      userId: UserId,
      archived: boolean,
    ) {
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

    /** Locks the User's Guest for a write. */
    const lockOwnedGuest = (userId: UserId, guestId: GuestId) =>
      database
        .select()
        .from(guestsTable)
        .where(and(eq(guestsTable.id, guestId), eq(guestsTable.userId, userId)))
        .for("update")
        .pipe(Effect.map(Array.head));

    const listActive: Guests["Service"]["listActive"] = Effect.fn(
      "Guests.listActive",
    )((userId) => listByArchiveState(userId, false));

    const listArchived: Guests["Service"]["listArchived"] = Effect.fn(
      "Guests.listArchived",
    )((userId) => listByArchiveState(userId, true));

    const create: Guests["Service"]["create"] = Effect.fn("Guests.create")(
      function* (userId, input) {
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

            const values = yield* toInsert({
              id: yield* id.makeFromBrandedSchema(GuestId),
              userId,
              name: input.name,
              photo: input.photo,
            });

            const row = Array.head(
              yield* database.insert(guestsTable).values(values).returning(),
            );

            if (Option.isNone(row)) {
              return yield* Effect.die("Guests.create: insert returned no row");
            }

            return yield* fromRow(row.value);
          }),
        );
      },
    );

    const update: Guests["Service"]["update"] = Effect.fn("Guests.update")(
      function* (userId, guestId, input) {
        return yield* database.transaction(() =>
          Effect.gen(function* () {
            const existing = yield* lockOwnedGuest(userId, guestId);

            if (Option.isNone(existing)) {
              return yield* new GuestNotFound({ guestId });
            }

            if (existing.value.archivedAt !== null) {
              return yield* new GuestArchived({ guestId });
            }

            if (input.name === undefined && input.photo === undefined) {
              return yield* fromRow(existing.value);
            }

            const row = Array.head(
              yield* database
                .update(guestsTable)
                .set({
                  ...exactOptional(input.name, (name) => ({ name })),
                  ...exactOptional(input.photo, (photo) => ({ photo })),
                })
                .where(eq(guestsTable.id, guestId))
                .returning(),
            );

            if (Option.isNone(row)) {
              return yield* Effect.die("Guests.update: update returned no row");
            }

            return yield* fromRow(row.value);
          }),
        );
      },
    );

    const archive: Guests["Service"]["archive"] = Effect.fn("Guests.archive")(
      function* (userId, guestId) {
        return yield* database.transaction(() =>
          Effect.gen(function* () {
            const now = DateTime.toDateUtc(yield* DateTime.now);
            const existing = yield* lockOwnedGuest(userId, guestId);

            if (Option.isNone(existing)) {
              return yield* new GuestNotFound({ guestId });
            }

            // Idempotent: keep the original `archivedAt`.
            if (existing.value.archivedAt !== null) {
              return yield* fromRow(existing.value);
            }

            const row = Array.head(
              yield* database
                .update(guestsTable)
                .set({ archivedAt: now })
                .where(eq(guestsTable.id, guestId))
                .returning(),
            );

            if (Option.isNone(row)) {
              return yield* Effect.die(
                "Guests.archive: update returned no row",
              );
            }

            // Visits for Events that already started are history and stay intact.
            yield* visits.removeGuestFromFuture(userId, guestId);

            return yield* fromRow(row.value);
          }),
        );
      },
    );

    return Guests.of({ listActive, listArchived, create, update, archive });
  }),
);
