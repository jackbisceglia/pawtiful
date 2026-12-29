import { NoStoreMiddleware } from "@pawtiful/core/modules/api/contract/middleware/no-store";
import { Effect, Layer } from "effect";
import { HttpEffect, HttpServerResponse } from "effect/http";

export const NoStoreMiddlewareLayer = Layer.succeed(
  NoStoreMiddleware,
  HttpEffect.withPreResponseHandler((_request, response) =>
    Effect.succeed(
      HttpServerResponse.setHeader(response, "cache-control", "no-store"),
    ),
  ),
);
