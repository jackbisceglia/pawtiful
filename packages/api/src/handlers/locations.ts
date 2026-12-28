import { Api } from "@pawtiful/core/modules/api/contract";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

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
        "list",
        Effect.fn("LocationsHttpApi.list")(function* () {
          return yield* locations.list();
        }, dieOnInfrastructureError),
      )
      .handle(
        "listSaved",
        Effect.fn("LocationsHttpApi.listSaved")(function* (ctx) {
          const session = yield* requireAuthenticatedSession(auth, ctx);

          return yield* locations.listSaved(session.userId);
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
      )
      .handle(
        "save",
        Effect.fn("LocationsHttpApi.save")(function* (ctx) {
          const session = yield* requireAuthenticatedSession(auth, ctx);

          return yield* locations.save(session.userId, ctx.params.locationId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "unsave",
        Effect.fn("LocationsHttpApi.unsave")(function* (ctx) {
          const session = yield* requireAuthenticatedSession(auth, ctx);

          return yield* locations.unsave(session.userId, ctx.params.locationId);
        }, dieOnInfrastructureError),
      );
  }),
);
