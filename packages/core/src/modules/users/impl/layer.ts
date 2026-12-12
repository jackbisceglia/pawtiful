import { eq } from "drizzle-orm";
import { Array, DateTime, Effect, Layer, Option } from "effect";

import { isConstraintViolation } from "../../../lib/database/constraints.js";
import { PostgresErrorCode } from "../../../lib/database/errors.js";
import { Database } from "../../../lib/database/service.js";
import { Id } from "../../../lib/id/service.js";
import { exactOptional } from "../../../lib/utils.js";
import { authSessionsTable } from "../../auth/contract/sql.js";
import { Visits } from "../../visits/contract/service.js";
import {
  UserAlreadyExists,
  UserArchived,
  UserNotFound,
} from "../contract/errors.js";
import { UserId } from "../contract/schema.js";
import { Users } from "../contract/service.js";
import { usersTable } from "../contract/sql.js";
import { fromRow, toInsert } from "./row.js";

export const UsersLayer = Layer.effect(
  Users,
  Effect.gen(function* () {
    const database = yield* Database;
    const id = yield* Id;
    const visits = yield* Visits;

    const get: Users["Service"]["get"] = Effect.fn("Users.get")(
      function* (userId) {
        const row = yield* database.query.usersTable.findFirst({
          where: { id: userId },
        });

        if (!row) {
          return yield* new UserNotFound({ key: "id", value: userId });
        }

        return yield* fromRow(row);
      },
    );

    const getByEmail: Users["Service"]["getByEmail"] = Effect.fn(
      "Users.getByEmail",
    )(function* (email) {
      const row = yield* database.query.usersTable.findFirst({
        where: { email },
      });

      if (!row) {
        return yield* new UserNotFound({ key: "email", value: email });
      }

      return yield* fromRow(row);
    });

    const create: Users["Service"]["create"] = Effect.fn("Users.create")(
      function* (input) {
        const userId = yield* id.makeFromBrandedSchema(UserId);
        const values = yield* toInsert({ ...input, id: userId });
        const rows = yield* database
          .insert(usersTable)
          .values(values)
          .returning()
          .pipe(
            Effect.mapError((error) =>
              isConstraintViolation(
                error,
                PostgresErrorCode.UniqueViolation,
                "users_email_idx",
              )
                ? new UserAlreadyExists({ email: input.email })
                : error,
            ),
          );

        const row = Array.head(rows);

        if (Option.isNone(row)) {
          return yield* Effect.die("Users.create: insert returned no row");
        }

        return yield* fromRow(row.value);
      },
    );

    const update: Users["Service"]["update"] = Effect.fn("Users.update")(
      function* (userId, input) {
        return yield* database.transaction(() =>
          Effect.gen(function* () {
            const current = Array.head(
              yield* database
                .select()
                .from(usersTable)
                .where(eq(usersTable.id, userId))
                .for("update"),
            );

            if (Option.isNone(current)) {
              return yield* new UserNotFound({ key: "id", value: userId });
            }

            if (current.value.archivedAt !== null) {
              return yield* new UserArchived({ userId });
            }

            if (input.displayName === undefined && input.photo === undefined) {
              return yield* fromRow(current.value);
            }

            const row = Array.head(
              yield* database
                .update(usersTable)
                .set({
                  ...exactOptional(input.displayName, (displayName) => ({
                    name: displayName,
                  })),
                  ...exactOptional(input.photo, (photo) => ({ image: photo })),
                })
                .where(eq(usersTable.id, userId))
                .returning(),
            );

            if (Option.isNone(row)) {
              return yield* Effect.die("Users.update: update returned no row");
            }

            return yield* fromRow(row.value);
          }),
        );
      },
    );

    const archive: Users["Service"]["archive"] = Effect.fn("Users.archive")(
      function* (userId) {
        const now = DateTime.toDateUtc(yield* DateTime.now);

        return yield* database.transaction(() =>
          Effect.gen(function* () {
            const current = Array.head(
              yield* database
                .select()
                .from(usersTable)
                .where(eq(usersTable.id, userId))
                .for("update"),
            );

            if (Option.isNone(current)) {
              return yield* new UserNotFound({ key: "id", value: userId });
            }

            // Idempotent: keep the original `archivedAt` and touch nothing else.
            if (current.value.archivedAt !== null) {
              return yield* fromRow(current.value);
            }

            const row = Array.head(
              yield* database
                .update(usersTable)
                .set({ archivedAt: now })
                .where(eq(usersTable.id, userId))
                .returning(),
            );

            if (Option.isNone(row)) {
              return yield* Effect.die("Users.archive: update returned no row");
            }

            yield* database
              .delete(authSessionsTable)
              .where(eq(authSessionsTable.userId, userId));

            yield* visits.cancelFuture(userId);

            return yield* fromRow(row.value);
          }),
        );
      },
    );

    return Users.of({ get, getByEmail, create, update, archive });
  }),
);
