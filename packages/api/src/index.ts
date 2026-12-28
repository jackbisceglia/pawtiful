import { WebUrl } from "@pawtiful/core/lib/config/web";
import { Api } from "@pawtiful/core/modules/api/contract";
import { SessionMiddleware } from "@pawtiful/core/modules/api/contract/middleware/session";
import { Effect, Layer } from "effect";
import { HttpEffect, HttpRouter, HttpServerResponse } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import { AuthGroupLayer } from "./handlers/auth.js";
import { GuestsGroupLayer } from "./handlers/guests.js";
import { HealthGroupLayer } from "./handlers/health.js";
import { LocationsGroupLayer } from "./handlers/locations.js";
import { UserGroupLayer } from "./handlers/user.js";
import { VisitsGroupLayer } from "./handlers/visits.js";

const CorsLayer = Layer.unwrap(
  Effect.gen(function* () {
    const origin = yield* WebUrl;

    return HttpRouter.cors({
      allowedOrigins: [origin],
      allowedMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    });
  }),
);

const SessionMiddlewareLayer = Layer.succeed(
  SessionMiddleware,
  HttpEffect.withPreResponseHandler((_request, response) =>
    Effect.succeed(
      HttpServerResponse.setHeader(response, "cache-control", "no-store"),
    ),
  ),
);

export const HttpApiLayer = Layer.mergeAll(
  HttpApiBuilder.layer(Api).pipe(
    Layer.provide(
      Layer.mergeAll(
        HealthGroupLayer,
        AuthGroupLayer,
        UserGroupLayer,
        GuestsGroupLayer,
        LocationsGroupLayer,
        VisitsGroupLayer,
      ).pipe(Layer.provideMerge(SessionMiddlewareLayer)),
    ),
  ),
  CorsLayer,
);
