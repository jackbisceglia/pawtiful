import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

import { ViteConfigProviderLayer } from "../config/ViteProvider.js";

export const BrowserHttpClientLayer = HttpClient.layerMergedContext(
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;
    const baseUrl = yield* ApiUrl;

    return client.pipe(HttpClient.mapRequest(HttpClientRequest.prependUrl(baseUrl)), HttpClient.timeout("10 seconds"));
  }),
).pipe(
  Layer.provide([
    FetchHttpClient.layer,
    ViteConfigProviderLayer,
    Layer.succeed(FetchHttpClient.RequestInit, { credentials: "include" }),
  ]),
);
