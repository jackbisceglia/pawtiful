import { Api } from "@pawtiful/core/modules/api/contract";
import { UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";

export class ScheduleQuery extends UiHttpApi.QueryService<ScheduleQuery>()("visits/Schedule", {
  api: Api,
  client: ApiClient,
  group: "locations",
  endpoint: "listEvents",
  staleTime: "15 seconds",
  refetchInterval: "1 minute",
}) {}
