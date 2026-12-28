import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect } from "effect";
import { HttpApiClientError } from "effect/http-api";
import { Query, UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";

export class LocationByIdQuery extends Query.Service<LocationByIdQuery>()("locations/ById", {
  ...UiHttpApi.schemas({ api: Api, group: "locations", endpoint: "get" }),
  staleTime: "1 minute",
  server: false,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ApiClient;

      return (args) => HttpApiClientError.wrap(client.locations.get(args));
    }),
  );
}
