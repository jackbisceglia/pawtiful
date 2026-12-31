import { Api } from "@pawtiful/core/modules/api/contract";
import type { UserId } from "@pawtiful/core/modules/users/contract/schema";
import type { EventWithVisits } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, type DateTime, Equal, Option } from "effect";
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

export const eventAt = (startsAt: DateTime.Utc, events: readonly EventWithVisits[]) =>
  Array.findFirst(events, (event) => Equal.equals(event.startsAt, startsAt));

export const visitBy = (userId: UserId, startsAt: DateTime.Utc, events: readonly EventWithVisits[]) =>
  Option.flatMap(eventAt(startsAt, events), ({ visits }) => Array.findFirst(visits, ({ user }) => user.id === userId));
