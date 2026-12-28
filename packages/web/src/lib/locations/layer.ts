import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { LocationsGroup } from "@pawtiful/core/modules/api/contract/locations";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";

import { ViteConfigProvider } from "../config/ViteProvider.js";
import { Locations } from "./service.js";

export const LocationsLayer = Layer.effect(
  Locations,
  Effect.gen(function* () {
    const api = yield* HttpApiClient.fromGroup(LocationsGroup, { baseUrl: `${yield* ApiUrl}/api` });

    const list = api.list().pipe(
      Effect.timeout("10 seconds"),
      Effect.mapError(() => "Unavailable" as const),
      Effect.withSpan("Locations.list"),
    );

    return Locations.of({ list });
  }),
).pipe(Layer.provide([ViteConfigProvider, FetchHttpClient.layer]));
