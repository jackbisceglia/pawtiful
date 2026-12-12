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
import { fromRow, fromRows, toInsert } from "./row.js";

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

      return yield* fromRows(rows);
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

    type ListActive = Guests["Service"]["listActive"];
    const listActive: ListActive = Effect.fn("Guests.listActive")((userId) =>
      listByArchiveState(userId, false),
    );

    type ListArchived = Guests["Service"]["listArchived"];
    const listArchived: ListArchived = Effect.fn("Guests.listArchived")(
      (userId) => listByArchiveState(userId, true),
    );

    type Create = Guests["Service"]["create"];
    const create: Create = Effect.fn("Guests.create")(
      function* (userId, input) {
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

    type Update = Guests["Service"]["update"];
    const update: Update = Effect.fn("Guests.update")(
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

    type Archive = Guests["Service"]["archive"];
    const archive: Archive = Effect.fn("Guests.archive")(
      function* (userId, guestId) {
        const now = yield* DateTime.now;
        const existing = yield* lockOwnedGuest(userId, guestId);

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

        yield* visits.removeGuestFromFuture(userId, guestId);

        return yield* fromRow(row.value);
      },
      (effect) => database.transaction(() => effect),
    );

    return Guests.of({ listActive, listArchived, create, update, archive });
  }),
);
