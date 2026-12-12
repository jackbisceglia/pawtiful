import { and, eq, isNull } from "drizzle-orm";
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

    const listByArchiveState = Effect.fnUntraced(function* (
      userId: UserId,
      archived: boolean,
    ) {
      const rows = yield* database.query.guestsTable.findMany({
        where: {
          userId,
          archivedAt: archived ? { isNotNull: true } : { isNull: true },
        },
        orderBy: { createdAt: "asc", id: "asc" },
      });

      return yield* Effect.forEach(rows, fromRow);
    });

    const lockOwnedGuest = Effect.fnUntraced(function* (
      userId: UserId,
      guestId: GuestId,
    ) {
      const row = Array.head(
        yield* database
          .select()
          .from(guestsTable)
          .where(
            and(eq(guestsTable.id, guestId), eq(guestsTable.userId, userId)),
          )
          .for("update"),
      );

      if (Option.isNone(row)) {
        return yield* new GuestNotFound({ guestId });
      }

      return row.value;
    });

    const listActive: Guests["Service"]["listActive"] = Effect.fn(
      "Guests.listActive",
    )((userId) => listByArchiveState(userId, false));

    const listArchived: Guests["Service"]["listArchived"] = Effect.fn(
      "Guests.listArchived",
    )((userId) => listByArchiveState(userId, true));

    const create: Guests["Service"]["create"] = Effect.fn("Guests.create")(
      function* (userId, input) {
        // Serializes concurrent creates for one User so the active cap holds.
        yield* database
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(eq(usersTable.id, userId))
          .for("update");

        const activeCount = yield* database.$count(
          guestsTable,
          and(eq(guestsTable.userId, userId), isNull(guestsTable.archivedAt)),
        );

        if (activeCount >= MAX_ACTIVE_GUESTS_PER_USER) {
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
      },
      (effect) => database.transaction(() => effect),
    );

    const update: Guests["Service"]["update"] = Effect.fn("Guests.update")(
      function* (userId, guestId, input) {
        const existing = yield* lockOwnedGuest(userId, guestId);

        if (existing.archivedAt !== null) {
          return yield* new GuestArchived({ guestId });
        }

        if (input.name === undefined && input.photo === undefined) {
          return yield* fromRow(existing);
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
      },
      (effect) => database.transaction(() => effect),
    );

    const archive: Guests["Service"]["archive"] = Effect.fn("Guests.archive")(
      function* (userId, guestId) {
        const now = yield* DateTime.now;
        const existing = yield* lockOwnedGuest(userId, guestId);

        // Idempotent: keep the original `archivedAt`.
        if (existing.archivedAt !== null) {
          return yield* fromRow(existing);
        }

        const row = Array.head(
          yield* database
            .update(guestsTable)
            .set({ archivedAt: DateTime.toDateUtc(now) })
            .where(eq(guestsTable.id, guestId))
            .returning(),
        );

        if (Option.isNone(row)) {
          return yield* Effect.die("Guests.archive: update returned no row");
        }

        // Visits for Events that already started are history and stay intact.
        yield* visits.removeGuestFromFuture(userId, guestId);

        return yield* fromRow(row.value);
      },
      (effect) => database.transaction(() => effect),
    );

    return Guests.of({ listActive, listArchived, create, update, archive });
  }),
);
