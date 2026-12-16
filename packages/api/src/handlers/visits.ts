import { Api } from "@pawtiful/core/modules/api/contract";
import { AuthenticatedSession } from "@pawtiful/core/modules/api/contract/middleware/session";
import { Visits } from "@pawtiful/core/modules/visits/contract/service";
import { Effect, Match } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { dieOnInfrastructureError } from "../lib/errors.js";

export const VisitsGroupLayer = HttpApiBuilder.group(
  Api,
  "visits",
  Effect.fn("VisitsHttpApi.group")(function* (handlers) {
    const visits = yield* Visits;

    return handlers
      .handle(
        "listUpcoming",
        Effect.fn("VisitsHttpApi.listUpcoming")(function* () {
          const session = yield* AuthenticatedSession;

          return yield* visits.listUpcoming(session.userId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "get",
        Effect.fn("VisitsHttpApi.get")(function* (ctx) {
          const session = yield* AuthenticatedSession;

          return yield* visits.get(session.userId, ctx.params.visitId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "create",
        Effect.fn("VisitsHttpApi.create")(function* (ctx) {
          const session = yield* AuthenticatedSession;

          return yield* Match.value(ctx.payload).pipe(
            Match.when({ eventId: Match.defined }, (payload) =>
              visits.joinEvent(session.userId, payload),
            ),
            Match.when({ locationId: Match.defined }, (payload) =>
              visits.schedule(session.userId, payload),
            ),
            Match.exhaustive,
          );
        }, dieOnInfrastructureError),
      )
      .handle(
        "update",
        Effect.fn("VisitsHttpApi.update")(function* (ctx) {
          const session = yield* AuthenticatedSession;

          return yield* Match.value(ctx.payload).pipe(
            Match.when({ guestIds: Match.defined }, (payload) =>
              visits.updateGuests(
                session.userId,
                ctx.params.visitId,
                payload.guestIds,
              ),
            ),
            Match.when({ locationId: Match.defined }, (payload) =>
              visits.reschedule(session.userId, ctx.params.visitId, payload),
            ),
            Match.exhaustive,
          );
        }, dieOnInfrastructureError),
      )
      .handle(
        "cancel",
        Effect.fn("VisitsHttpApi.cancel")(function* (ctx) {
          const session = yield* AuthenticatedSession;

          return yield* visits.cancel(session.userId, ctx.params.visitId);
        }, dieOnInfrastructureError),
      );
  }),
);
