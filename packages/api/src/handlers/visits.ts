import { Api } from "@pawtiful/core/modules/api/contract";
import { Visits } from "@pawtiful/core/modules/visits/contract/service";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { Auth } from "../auth/auth.js";
import { dieOnInfrastructureError } from "../lib/errors.js";
import { requireAuthenticatedSession } from "../lib/session.js";

export const VisitsGroupLayer = HttpApiBuilder.group(
  Api,
  "visits",
  Effect.fn("VisitsHttpApi.group")(function* (handlers) {
    const auth = yield* Auth;
    const visits = yield* Visits;

    return handlers
      .handle(
        "listUpcoming",
        Effect.fn("VisitsHttpApi.listUpcoming")(function* (ctx) {
          const session = yield* requireAuthenticatedSession(auth, ctx);

          return yield* visits.listUpcoming(session.userId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "get",
        Effect.fn("VisitsHttpApi.get")(function* (ctx) {
          const session = yield* requireAuthenticatedSession(auth, ctx);

          return yield* visits.get(session.userId, ctx.params.visitId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "create",
        Effect.fn("VisitsHttpApi.create")(function* (ctx) {
          const session = yield* requireAuthenticatedSession(auth, ctx);

          if (ctx.payload.eventId !== undefined) {
            return yield* visits.joinEvent(session.userId, ctx.payload);
          }

          return yield* visits.schedule(session.userId, ctx.payload);
        }, dieOnInfrastructureError),
      )
      .handle(
        "update",
        Effect.fn("VisitsHttpApi.update")(function* (ctx) {
          const session = yield* requireAuthenticatedSession(auth, ctx);

          if (ctx.payload.guestIds !== undefined) {
            return yield* visits.updateGuests(
              session.userId,
              ctx.params.visitId,
              ctx.payload.guestIds,
            );
          }

          return yield* visits.reschedule(
            session.userId,
            ctx.params.visitId,
            ctx.payload,
          );
        }, dieOnInfrastructureError),
      )
      .handle(
        "cancel",
        Effect.fn("VisitsHttpApi.cancel")(function* (ctx) {
          const session = yield* requireAuthenticatedSession(auth, ctx);

          return yield* visits.cancel(session.userId, ctx.params.visitId);
        }, dieOnInfrastructureError),
      );
  }),
);
