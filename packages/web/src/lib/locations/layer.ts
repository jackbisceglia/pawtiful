import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { LocationsGroup } from "@pawtiful/core/modules/api/contract/locations";
import type { CreateLocationInput } from "@pawtiful/core/modules/locations/contract/schema";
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
    const create = Effect.fn("Locations.create")((payload: CreateLocationInput) =>
      api.create({ payload }).pipe(
        Effect.provideService(FetchHttpClient.RequestInit, { credentials: "include" }),
        Effect.timeout("10 seconds"),
        Effect.mapError((error) =>
          error._tag === "Unauthorized" || error._tag === "Forbidden"
            ? ("AccessDenied" as const)
            : ("Unavailable" as const),
        ),
      ),
    );

    return Locations.of({ list, create });
  }),
).pipe(Layer.provide([ViteConfigProvider, FetchHttpClient.layer]));
