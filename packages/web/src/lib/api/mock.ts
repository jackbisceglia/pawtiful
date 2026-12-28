import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect, Layer } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { HttpApiClient } from "effect/http-api";

import { ApiClient } from "./service.js";

export const mockApiClientLayer = (respond?: () => Response) =>
  Layer.effect(
    ApiClient,
    HttpApiClient.makeWith(Api, {
      baseUrl: "https://api.example.com",
      httpClient: HttpClient.make((request) =>
        respond
          ? Effect.sync(() => HttpClientResponse.fromWeb(request, respond()))
          : Effect.die("API requests must run in the browser"),
      ),
    }),
  );
