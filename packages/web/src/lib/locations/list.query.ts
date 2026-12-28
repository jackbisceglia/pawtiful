import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Schema } from "effect";
import { Query } from "effect/ui";

import { LocationRequestError } from "./errors.js";
import { Locations } from "./service.js";

export class LocationListQuery extends Query.Service<LocationListQuery>()("locations/List", {
  success: Schema.Array(Location),
  error: LocationRequestError,
  server: false,
  staleTime: "1 minute",
}) {
  static readonly layer = this.toLayer(() => Locations.use((locations) => locations.list));
}

export const locationList = { query: LocationListQuery, args: () => ({}), restore: false } as const;
