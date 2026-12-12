import { eq } from "drizzle-orm";
import { DateTime, Effect, Layer } from "effect";

import { isConstraintViolation } from "../../../lib/database/constraints.js";
import {
  PostgresErrorCode,
  type EffectDrizzleQueryError,
} from "../../../lib/database/errors.js";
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
import type {
  CreateUserInput,
  EmailAddress,
  UpdateUserInput,
} from "../contract/schema.js";
import { Users } from "../contract/service.js";
import { usersTable } from "../contract/sql.js";
import { fromRow, toInsert } from "./row.js";

/** Unwraps a single-row result that SQL guarantees exists. */
const onlyRow = <A>(rows: readonly A[]): Effect.Effect<A> => {
  const row = rows[0];

  return row === undefined
    ? Effect.die("expected a row from the users table")
    : Effect.succeed(row);
};

export const UsersLayer = Layer.effect(
  Users,
  Effect.gen(function* () {
    const database = yield* Database;
    const id = yield* Id;
    const visits = yield* Visits;

    const get = Effect.fn("Users.get")(function* (userId: UserId) {
      const rows = yield* database
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, userId));
      const row = rows[0];

      if (row === undefined) {
        return yield* new UserNotFound({ key: "id", value: userId });
      }

      return yield* fromRow(row);
    });

    const getByEmail = Effect.fn("Users.getByEmail")(function* (
      email: EmailAddress,
    ) {
      const rows = yield* database
        .select()
        .from(usersTable)
        .where(eq(usersTable.email, email));
      const row = rows[0];

      if (row === undefined) {
        return yield* new UserNotFound({ key: "email", value: email });
      }

      return yield* fromRow(row);
    });

    const create = Effect.fn("Users.create")(function* (
      input: CreateUserInput,
    ) {
      const userId = yield* id.makeFromBrandedSchema(UserId);
      const values = yield* toInsert({ ...input, id: userId });
      const rows = yield* database
        .insert(usersTable)
        .values(values)
        .returning()
        .pipe(
          Effect.catchTag(
            "EffectDrizzleQueryError",
            (
              error,
            ): Effect.Effect<
              never,
              UserAlreadyExists | EffectDrizzleQueryError
            > =>
              isConstraintViolation(
                error,
                PostgresErrorCode.UniqueViolation,
                "users_email_idx",
              )
                ? Effect.fail(new UserAlreadyExists({ email: input.email }))
                : Effect.fail(error),
          ),
        );

      return yield* fromRow(yield* onlyRow(rows));
    });

    const update = Effect.fn("Users.update")(function* (
      userId: UserId,
      input: UpdateUserInput,
    ) {
      return yield* database.transaction(() =>
        Effect.gen(function* () {
          const currentRows = yield* database
            .select()
            .from(usersTable)
            .where(eq(usersTable.id, userId))
            .for("update");
          const current = currentRows[0];

          if (current === undefined) {
            return yield* new UserNotFound({ key: "id", value: userId });
          }

          if (current.archivedAt !== null) {
            return yield* new UserArchived({ userId });
          }

          if (input.displayName === undefined && input.photo === undefined) {
            return yield* fromRow(current);
          }

          const rows = yield* database
            .update(usersTable)
            .set({
              ...exactOptional(input.displayName, (displayName) => ({
                name: displayName,
              })),
              ...exactOptional(input.photo, (photo) => ({ image: photo })),
            })
            .where(eq(usersTable.id, userId))
            .returning();

          return yield* fromRow(yield* onlyRow(rows));
        }),
      );
    });

    const archive = Effect.fn("Users.archive")(function* (userId: UserId) {
      const now = DateTime.toDateUtc(yield* DateTime.now);

      return yield* database.transaction(() =>
        Effect.gen(function* () {
          const currentRows = yield* database
            .select()
            .from(usersTable)
            .where(eq(usersTable.id, userId))
            .for("update");
          const current = currentRows[0];

          if (current === undefined) {
            return yield* new UserNotFound({ key: "id", value: userId });
          }

          // Idempotent: keep the original `archivedAt` and touch nothing else.
          if (current.archivedAt !== null) {
            return yield* fromRow(current);
          }

          const rows = yield* database
            .update(usersTable)
            .set({ archivedAt: now })
            .where(eq(usersTable.id, userId))
            .returning();

          yield* database
            .delete(authSessionsTable)
            .where(eq(authSessionsTable.userId, userId));

          yield* visits.cancelFuture(userId);

          return yield* fromRow(yield* onlyRow(rows));
        }),
      );
    });

    return Users.of({ get, getByEmail, create, update, archive });
  }),
);
