import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { Api } from "@pawtiful/core/modules/api/contract";
import { SessionMiddleware, sessionUserHeader } from "@pawtiful/core/modules/api/contract/middleware/session";
import { Effect, Layer, Option } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { HttpApiClient, HttpApiMiddleware } from "effect/http-api";
import { AsyncResult } from "effect/reactivity";
import { Query } from "effect/ui";

import { Session } from "../auth/session.query.js";
import { ViteConfigProviderLayer } from "../config/ViteProvider.js";
import { ApiClient, RequestUser } from "./service.js";

const SessionClientLayer = HttpApiMiddleware.layerClient(
  SessionMiddleware,
  Effect.fnUntraced(function* ({ request, next }) {
    const cache = yield* Effect.serviceOption(Query.Cache);
    if (Option.isNone(cache)) return yield* Effect.interrupt;

    const session = yield* Session.peek({}).pipe(Effect.provideService(Query.Cache, cache.value));
    if (session.waiting || !AsyncResult.isSuccess(session) || Option.isNone(session.value)) {
      return yield* Effect.interrupt;
    }

    const userId = session.value.value.id;
    const origin = yield* RequestUser;
    if (Option.isSome(origin) && origin.value !== userId) return yield* Effect.interrupt;

    return yield* next(HttpClientRequest.setHeader(request, sessionUserHeader, userId));
  }),
);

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

export const ApiClientLayer = Layer.provide(
  Layer.effect(ApiClient, HttpApiClient.make(Api)),
  [BrowserHttpClientLayer, SessionClientLayer],
);

export const DisabledApiClientLayer = Layer.provide(
  Layer.effect(ApiClient, HttpApiClient.make(Api)),
  DisabledHttpClientLayer,
);
