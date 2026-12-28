import { Api } from "@pawtiful/core/modules/api/contract";
import { UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";

export class LocationByIdQuery extends UiHttpApi.QueryService<LocationByIdQuery>()("locations/ById", {
  api: Api,
  client: ApiClient,
  group: "locations",
  endpoint: "get",
  staleTime: "1 minute",
}) {}
