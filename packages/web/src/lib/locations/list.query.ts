import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Schema } from "effect";
import { HttpClientError } from "effect/http";
import { Query } from "effect/ui";

import { ApiClient } from "../api/service.js";

export class LocationListQuery extends Query.Service<LocationListQuery>()("locations/List", {
  success: Schema.Array(Location),
  error: Schema.Union([Schema.declare(HttpClientError.isHttpClientError), Schema.declare(Schema.isSchemaError)]),
  server: false,
  staleTime: "1 minute",
}) {
  static readonly layer = this.toLayer(() => ApiClient.use((api) => api.locations.list()));
}

export const locationList = { query: LocationListQuery, args: () => ({}), restore: false } as const;
