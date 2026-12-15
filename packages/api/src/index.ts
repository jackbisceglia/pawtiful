import { Api } from "@pawtiful/core/modules/api/contract/api";
import { WebUrl } from "@pawtiful/core/lib/config/web";
import { Effect, Layer } from "effect";
import { HttpEffect, HttpRouter, HttpServerResponse } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import { SessionLayer } from "./auth/session.js";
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
      allowedMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    });
  }),
);

// A pre-response handler also reaches responses rendered from failures and defects.
const NoStoreLayer = HttpRouter.middleware(
  HttpEffect.withPreResponseHandler((_request, response) =>
    Effect.succeed(
      HttpServerResponse.setHeader(response, "cache-control", "no-store"),
    ),
  ),
  { global: true },
);

const GroupsLayer = Layer.mergeAll(
  HealthGroupLayer,
  AuthGroupLayer,
  UserGroupLayer,
  GuestsGroupLayer,
  LocationsGroupLayer,
  VisitsGroupLayer,
).pipe(Layer.provide(SessionLayer));

export const HttpApiLayer = Layer.mergeAll(
  HttpApiBuilder.layer(Api).pipe(Layer.provide(GroupsLayer)),
  CorsLayer,
  NoStoreLayer,
);
