import { Api } from "@pawtiful/core/modules/api/contract";
import { AuthenticatedSession } from "@pawtiful/core/modules/api/contract/middleware/session";
import { Guests } from "@pawtiful/core/modules/guests/contract/service";
import { Effect, Match } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { dieOnInfrastructureError } from "../lib/errors.js";

export const GuestsGroupLayer = HttpApiBuilder.group(
  Api,
  "guests",
  Effect.fn("GuestsHttpApi.group")(function* (handlers) {
    const guests = yield* Guests;

    return handlers
      .handle(
        "list",
        Effect.fn("GuestsHttpApi.list")(function* (ctx) {
          const session = yield* AuthenticatedSession;

          return yield* Match.value(ctx.query.status).pipe(
            Match.whenOr("active", undefined, () =>
              guests.listActive(session.userId),
            ),
            Match.when("archived", () => guests.listArchived(session.userId)),
            Match.exhaustive,
          );
        }, dieOnInfrastructureError),
      )
      .handle(
        "create",
        Effect.fn("GuestsHttpApi.create")(function* (ctx) {
          const session = yield* AuthenticatedSession;

          return yield* guests.create(session.userId, ctx.payload);
        }, dieOnInfrastructureError),
      )
      .handle(
        "update",
        Effect.fn("GuestsHttpApi.update")(function* (ctx) {
          const session = yield* AuthenticatedSession;

          return yield* guests.update(
            session.userId,
            ctx.params.guestId,
            ctx.payload,
          );
        }, dieOnInfrastructureError),
      )
      .handle(
        "archive",
        Effect.fn("GuestsHttpApi.archive")(function* (ctx) {
          const session = yield* AuthenticatedSession;

          return yield* guests.archive(session.userId, ctx.params.guestId);
        }, dieOnInfrastructureError),
      );
  }),
);
