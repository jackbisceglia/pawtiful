import { Api } from "@pawtiful/core/modules/api/contract";
import { UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";

export class LocationListQuery extends UiHttpApi.QueryService<LocationListQuery>()("locations/List", {
  api: Api,
  client: ApiClient,
  group: "locations",
  endpoint: "list",
  staleTime: "1 minute",
}) {}

export const locationList = { query: LocationListQuery, args: () => ({}), restore: false } as const;
