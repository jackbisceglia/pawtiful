import { Api } from "@pawtiful/core/modules/api/contract";
import { UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";
import { ViewerData } from "../auth/session.query.js";

export class LocationByIdQuery extends UiHttpApi.QueryService<LocationByIdQuery>()("locations/ById", {
  api: Api,
  client: ApiClient,
  group: "locations",
  endpoint: "get",
  tags: [ViewerData],
  persist: false,
  staleTime: "1 minute",
}) {}
