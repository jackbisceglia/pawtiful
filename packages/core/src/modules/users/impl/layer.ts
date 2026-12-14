import { eq } from "drizzle-orm";
import { Array, Effect, Layer, Option, Schema } from "effect";

import { Database } from "../../../lib/database/service.js";
import { exactOptional } from "../../../lib/utils.js";
import { EventId } from "../../events/contract/schema.js";
import { Events } from "../../events/contract/service.js";
import { visitsTable } from "../../visits/contract/sql.js";
import { UserNotFound } from "../contract/errors.js";
import { Users } from "../contract/service.js";
import { usersTable } from "../contract/sql.js";
import { fromRow } from "./row.js";

type Service = Users["Service"];

export const UsersLayer = Layer.effect(
  Users,
  Effect.gen(function* () {
    const database = yield* Database;
    const events = yield* Events;

    const get: Service["get"] = Effect.fn("Users.get")(function* (userId) {
      const row = yield* database.query.usersTable.findFirst({
        where: { id: userId },
      });

      if (!row) {
        return yield* new UserNotFound({ userId });
      }

      return yield* fromRow(row);
    });

    const update: Service["update"] = Effect.fn("Users.update")(
      function* (userId, input) {
        if (input.displayName === undefined && input.photo === undefined) {
          return yield* get(userId);
        }

        return yield* database.transaction(() =>
          Effect.gen(function* () {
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
              return yield* new UserNotFound({ userId });
            }

            return yield* fromRow(row.value);
          }),
        );
      },
    );

    const remove: Service["remove"] = Effect.fn("Users.remove")(
      function* (userId) {
        yield* database.transaction(() =>
          Effect.gen(function* () {
            const user = yield* database
              .select({ id: usersTable.id })
              .from(usersTable)
              .where(eq(usersTable.id, userId))
              .for("update");

            if (Array.isReadonlyArrayEmpty(user)) {
              return yield* new UserNotFound({ userId });
            }

            const visits = yield* database
              .select({ eventId: visitsTable.eventId })
              .from(visitsTable)
              .where(eq(visitsTable.userId, userId))
              .for("update");
            const eventIds = yield* Schema.decodeEffect(Schema.Array(EventId))(
              visits.map((visit) => visit.eventId),
            );

            yield* database.delete(usersTable).where(eq(usersTable.id, userId));
            yield* events.cleanupEmptyImplicit(eventIds);
          }),
        );
      },
    );

    return Users.of({ get, update, remove });
  }),
);
