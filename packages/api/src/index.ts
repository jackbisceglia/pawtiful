import { WebUrl } from "@pawtiful/core/lib/config/web";
import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import { AuthGroupLayer } from "./handlers/auth.js";
import { GuestsGroupLayer } from "./handlers/guests.js";
import { HealthGroupLayer } from "./handlers/health.js";
import { LocationsGroupLayer } from "./handlers/locations.js";
import { UserGroupLayer } from "./handlers/user.js";
import { VisitsGroupLayer } from "./handlers/visits.js";
import { SessionMiddlewareLayer } from "./lib/session.js";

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
