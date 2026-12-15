import { Api } from "@pawtiful/core/modules/api/contract/api";
import { CurrentUser } from "@pawtiful/core/modules/api/contract/session";
import { Visits } from "@pawtiful/core/modules/visits/contract/service";
import { Effect } from "effect";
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
          return yield* visits
            .listUpcoming(id)
            .pipe(Effect.catchTags(infrastructureDefects));
        }),
      )
      .handle(
        "get",
        Effect.fn("VisitsHttpApi.get")(function* ({ params }) {
          const { id } = yield* CurrentUser;
          return yield* visits
            .get(id, params.visitId)
            .pipe(Effect.catchTags(infrastructureDefects));
        }),
      )
      .handle(
        "create",
        Effect.fn("VisitsHttpApi.create")(function* ({ payload }) {
          const { id } = yield* CurrentUser;
          if ("eventId" in payload) {
            return yield* visits
              .joinEvent(id, payload)
              .pipe(Effect.catchTags(infrastructureDefects));
          }
          return yield* visits
            .schedule(id, payload)
            .pipe(Effect.catchTags(infrastructureDefects));
        }),
      )
      .handle(
        "update",
        Effect.fn("VisitsHttpApi.update")(function* ({ params, payload }) {
          const { id } = yield* CurrentUser;
          if ("guestIds" in payload) {
            return yield* visits
              .updateGuests(id, params.visitId, payload.guestIds)
              .pipe(Effect.catchTags(infrastructureDefects));
          }
          return yield* visits
            .reschedule(id, params.visitId, payload)
            .pipe(Effect.catchTags(infrastructureDefects));
        }),
      )
      .handle(
        "cancel",
        Effect.fn("VisitsHttpApi.cancel")(function* ({ params }) {
          const { id } = yield* CurrentUser;
          yield* visits
            .cancel(id, params.visitId)
            .pipe(Effect.catchTags(infrastructureDefects));
        }),
      );
  }),
);
