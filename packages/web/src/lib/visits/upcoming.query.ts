import { Api } from "@pawtiful/core/modules/api/contract";
import { Option } from "effect";
import { type Query, UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";
import { User } from "../auth/schema.js";
import { ViewerData } from "../auth/session.query.js";

export class UpcomingVisitsQuery extends UiHttpApi.QueryService<UpcomingVisitsQuery>()("visits/Upcoming", {
  api: Api,
  client: ApiClient,
  group: "visits",
  endpoint: "listUpcoming",
  // Partition the browser cache by User. Only the session cookie goes to the server.
  args: { userId: User.fields.id },
  request: () => ({}),
  tags: [ViewerData],
  staleTime: "1 minute",
  idleTimeToLive: "5 minutes",
  refetchInterval: "1 minute",
  persist: false,
}) {}

export const upcomingVisits = {
  query: UpcomingVisitsQuery,
  args: ({ props }: { readonly props: { readonly session: Option.Option<User> } }) =>
    Option.map(props.session, ({ id }) => ({ userId: id })).pipe(Option.getOrUndefined),
  dropPrevious: true,
  restore: false,
} as const;

export type UpcomingVisitsResult = Query.Result<typeof UpcomingVisitsQuery>;
