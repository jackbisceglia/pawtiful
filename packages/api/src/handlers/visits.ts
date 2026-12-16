import { Api } from "@pawtiful/core/modules/api/contract/api";
import { CurrentUser } from "@pawtiful/core/modules/api/contract/session";
import { Visits } from "@pawtiful/core/modules/visits/contract/service";
import { Effect, Match } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { infrastructureDefects } from "./infrastructure.js";

export const VisitsGroupLayer = HttpApiBuilder.group(
  Api,
  "visits",
  Effect.fn(function* (handlers) {
    const visits = yield* Visits;

    return handlers
      .handle(
        "listUpcoming",
        Effect.fn("VisitsHttpApi.listUpcoming")(function* () {
          const { id } = yield* CurrentUser;

          return yield* visits.listUpcoming(id);
        }, Effect.catchTags(infrastructureDefects)),
      )
      .handle(
        "get",
        Effect.fn("VisitsHttpApi.get")(function* ({ params }) {
          const { id } = yield* CurrentUser;

          return yield* visits.get(id, params.visitId);
        }, Effect.catchTags(infrastructureDefects)),
      )
      .handle(
        "create",
        Effect.fn("VisitsHttpApi.create")(function* ({ payload }) {
          const { id } = yield* CurrentUser;

          return yield* Match.value(payload).pipe(
            Match.when({ eventId: Match.any }, (input) =>
              visits.joinEvent(id, input),
            ),
            Match.when({ locationId: Match.any }, (input) =>
              visits.schedule(id, input),
            ),
            Match.exhaustive,
          );
        }, Effect.catchTags(infrastructureDefects)),
      )
      .handle(
        "update",
        Effect.fn("VisitsHttpApi.update")(function* ({ params, payload }) {
          const { id } = yield* CurrentUser;

          return yield* Match.value(payload).pipe(
            Match.when({ guestIds: Match.any }, ({ guestIds }) =>
              visits.updateGuests(id, params.visitId, guestIds),
            ),
            Match.when({ locationId: Match.any }, (input) =>
              visits.reschedule(id, params.visitId, input),
            ),
            Match.exhaustive,
          );
        }, Effect.catchTags(infrastructureDefects)),
      )
      .handle(
        "cancel",
        Effect.fn("VisitsHttpApi.cancel")(function* ({ params }) {
          const { id } = yield* CurrentUser;

          yield* visits.cancel(id, params.visitId);
        }, Effect.catchTags(infrastructureDefects)),
      );
  }),
);
