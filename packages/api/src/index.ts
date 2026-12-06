import { Api } from "@pawtiful/core/contracts/api";
import { WebUrl } from "@pawtiful/core/lib/config/web";
import { Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import { PingGroupLayer } from "./handlers/ping.js";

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
  HttpApiBuilder.layer(Api).pipe(Layer.provide([PingGroupLayer])),
  CorsLayer,
);
