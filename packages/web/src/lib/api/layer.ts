import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";

import { ViteConfigProviderLayer } from "../config/ViteProvider.js";
import { ApiClient } from "./service.js";

const BrowserHttpClientLayer = FetchHttpClient.layer.pipe(
  Layer.provide(Layer.succeed(FetchHttpClient.RequestInit, { credentials: "include" })),
);

export const ApiClientLayer = Layer.effect(
  ApiClient,
  Effect.gen(function* () {
    return yield* HttpApiClient.make(Api, {
      baseUrl: yield* ApiUrl,
      transformClient: HttpClient.timeout("10 seconds"),
    });
  }),
).pipe(Layer.provide([ViteConfigProviderLayer, BrowserHttpClientLayer]));
