import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect, Layer, Option, Result } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest, Url } from "effect/http";
import { HttpApiClient } from "effect/http-api";

import { ViteConfigProviderLayer } from "../config/ViteProvider.js";
import { HomePreload } from "../home-preload/service.js";
import { ApiClient } from "./service.js";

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

const DisabledHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make(() => Effect.die("API requests must run in the browser")),
);

const pathOf = ({ url, urlParams }: HttpClientRequest.HttpClientRequest) =>
  Result.match(Url.make(url, urlParams, undefined), {
    onFailure: () => url,
    onSuccess: ({ pathname, search }) => `${pathname}${search}`,
  });

export const ApiClientLayer = Layer.effect(
  ApiClient,
  Effect.gen(function* () {
    const preload = yield* HomePreload;

    return yield* HttpApiClient.make(Api, {
      transformClient: HttpClient.transform(
        Effect.fnUntraced(function* (send, request) {
          if (request.method !== "GET") {
            // A change makes any reply still held out of date.
            yield* preload.discard;
            return yield* send;
          }

          const reply = yield* preload.take(pathOf(request));

          return yield* Option.match(reply, { onNone: () => send, onSome: Effect.succeed });
        }),
      ),
    });
  }),
).pipe(Layer.provide(BrowserHttpClientLayer));

export const DisabledApiClientLayer = Layer.provide(
  Layer.effect(ApiClient, HttpApiClient.make(Api)),
  DisabledHttpClientLayer,
);
