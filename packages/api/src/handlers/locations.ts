import { Api } from "@pawtiful/core/modules/api/contract";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Effect, Schema } from "effect";
import {
  HttpEffect,
  HttpServerResponse,
  type HttpServerRequest,
} from "effect/http";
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

    const viewer = Effect.fn("LocationsHttpApi.viewer")(function* (
      request: HttpServerRequest.HttpServerRequest,
    ) {
      yield* HttpEffect.appendPreResponseHandler((_request, response) =>
        Effect.succeed(
          HttpServerResponse.setHeader(response, "cache-control", "no-store"),
        ),
      );
      if (!request.headers.cookie) return undefined;
      const session = yield* auth
        .getSession(request.headers)
        .pipe(Effect.catchTag("AuthRequestError", () => Effect.succeed(null)));
      return session
        ? yield* Schema.decodeEffect(UserId)(session.user.id)
        : undefined;
    });

    return handlers
      .handle(
        "list",
        Effect.fn("LocationsHttpApi.list")(function* (ctx) {
          const viewerId = yield* viewer(ctx.request);
          return yield* locations.list(viewerId);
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
          const viewerId = yield* viewer(ctx.request);
          return yield* locations.get(ctx.params.locationId, viewerId);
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
