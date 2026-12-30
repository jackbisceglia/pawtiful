import { Api } from "@pawtiful/core/modules/api/contract";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { Effect, Option } from "effect";
import { HttpApiBuilder, HttpApiError } from "effect/http-api";

import { Auth } from "../auth/auth.js";
import { dieOnInfrastructureError } from "../lib/errors.js";
import {
  optionalAuthenticatedSession,
  requireAuthenticatedSession,
} from "../lib/session.js";

export const LocationsGroupLayer = HttpApiBuilder.group(
  Api,
  "locations",
  Effect.fn("LocationsHttpApi.group")(function* (handlers) {
    const auth = yield* Auth;
    const locations = yield* Locations;

    const savedSession = Effect.fn("LocationsHttpApi.savedSession")(function* (
      ctx: Parameters<typeof requireAuthenticatedSession>[1] & {
        readonly query: { readonly expectedUserId?: string };
      },
    ) {
      const session = yield* requireAuthenticatedSession(auth, ctx);
      // A cookie can change between a tap and the request reaching the Worker.
      if (ctx.query.expectedUserId !== undefined && ctx.query.expectedUserId !== session.userId) {
        return yield* new HttpApiError.Unauthorized({});
      }
      return session;
    });

    return handlers
      .handle(
        "list",
        Effect.fn("LocationsHttpApi.list")(function* (ctx) {
          const session = yield* optionalAuthenticatedSession(auth, ctx);
          const viewerId = Option.map(session, (s) => s.userId);

          return yield* locations.list(viewerId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "listSaved",
        Effect.fn("LocationsHttpApi.listSaved")(function* (ctx) {
          const session = yield* savedSession(ctx);

          return yield* locations.listSaved(session.userId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "get",
        Effect.fn("LocationsHttpApi.get")(function* (ctx) {
          const session = yield* optionalAuthenticatedSession(auth, ctx);
          const viewerId = Option.map(session, (s) => s.userId);

          return yield* locations.get(ctx.params.locationId, viewerId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "listEvents",
        Effect.fn("LocationsHttpApi.listEvents")(function* (ctx) {
          const location = yield* locations.getWithSchedule(
            ctx.params.locationId,
            ctx.query.day,
          );

          return location.schedule;
        }, dieOnInfrastructureError),
      )
      .handle(
        "save",
        Effect.fn("LocationsHttpApi.save")(function* (ctx) {
          const session = yield* savedSession(ctx);

          return yield* locations.save(session.userId, ctx.params.locationId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "unsave",
        Effect.fn("LocationsHttpApi.unsave")(function* (ctx) {
          const session = yield* savedSession(ctx);

          return yield* locations.unsave(session.userId, ctx.params.locationId);
        }, dieOnInfrastructureError),
      );
  }),
);
