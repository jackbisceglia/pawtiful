import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { HttpApiClient } from "effect/http-api";

import { ApiClient } from "./service.js";

const BrowserHttpClientLayer = HttpClient.layerMergedContext(
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;
    const baseUrl = yield* ApiUrl;

    return client.pipe(HttpClient.mapRequest(HttpClientRequest.prependUrl(baseUrl)), HttpClient.timeout("10 seconds"));
  }),
).pipe(
  Layer.provide([
    FetchHttpClient.layer,
    Layer.succeed(FetchHttpClient.RequestInit, { credentials: "include" }),
  ]),
);

const DisabledHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make(() => Effect.die("API requests must run in the browser")),
);

export const ApiClientLayer = Layer.provideMerge(
  Layer.effect(ApiClient, HttpApiClient.make(Api)),
  BrowserHttpClientLayer,
);

export const DisabledApiClientLayer = Layer.provideMerge(
  Layer.effect(ApiClient, HttpApiClient.make(Api)),
  DisabledHttpClientLayer,
);
