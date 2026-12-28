import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { HttpApiClient } from "effect/http-api";

import { ViteConfigProviderLayer } from "../config/ViteProvider.js";
import { ApiClient } from "./service.js";

const ClientLayer = Layer.effect(ApiClient, HttpApiClient.make(Api));

const BrowserHttpClientLayer = HttpClient.layerMergedContext(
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

const DisabledHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make(() => Effect.die("API requests must run in the browser")),
);

export const ApiClientLayer = ClientLayer.pipe(Layer.provide(BrowserHttpClientLayer));
export const DisabledApiClientLayer = ClientLayer.pipe(Layer.provide(DisabledHttpClientLayer));
