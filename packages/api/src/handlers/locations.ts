import { Api } from "@pawtiful/core/modules/api/contract";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { Effect } from "effect";
import { HttpApiBuilder, HttpApiError } from "effect/http-api";

import { Auth } from "../auth/auth.js";
import { dieOnInfrastructureError } from "../lib/errors.js";
import { requireAuthenticatedSession } from "../lib/session.js";

export const LocationsGroupLayer = HttpApiBuilder.group(
  Api,
  "locations",
  Effect.fn("LocationsHttpApi.group")(function* (handlers) {
    const auth = yield* Auth;
    const locations = yield* Locations;

    return handlers
      .handle(
        "create",
        Effect.fn("LocationsHttpApi.create")(function* (ctx) {
          const { user } = yield* requireAuthenticatedSession(auth, ctx);
          if (!user.canCreateLocation) {
            return yield* new HttpApiError.Forbidden({});
          }
          return yield* locations.create(ctx.payload);
        }, dieOnInfrastructureError),
      )
      .handle(
        "list",
        Effect.fn("LocationsHttpApi.list")(function* () {
          return yield* locations.list();
        }, dieOnInfrastructureError),
      )
      .handle(
        "get",
        Effect.fn("LocationsHttpApi.get")(function* (ctx) {
          return yield* locations.get(ctx.params.locationId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "listEvents",
        Effect.fn("LocationsHttpApi.listEvents")(function* (ctx) {
          const location = yield* locations.getWithSchedule(
            ctx.params.locationId,
            ctx.query,
          );

          return location.schedule;
        }, dieOnInfrastructureError),
      );
  }),
);
