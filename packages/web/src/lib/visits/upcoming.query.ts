import { Api } from "@pawtiful/core/modules/api/contract";
import { Option } from "effect";
import { UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";
import { User } from "../auth/schema.js";

export class UpcomingVisitsQuery extends UiHttpApi.QueryService<UpcomingVisitsQuery>()("visits/Upcoming", {
  api: Api,
  client: ApiClient,
  group: "visits",
  endpoint: "listUpcoming",
  // Partition the browser cache by User. Only the session cookie goes to the server.
  args: { userId: User.fields.id },
  request: () => ({}),
  staleTime: "15 seconds",
  persist: false,
}) {}

export const upcomingVisits = {
  query: UpcomingVisitsQuery,
  args: ({ props }: { readonly props: { readonly session: Option.Option<User> } }) =>
    Option.map(props.session, ({ id }) => ({ userId: id })).pipe(Option.getOrUndefined),
  dropPrevious: true,
  restore: false,
} as const;
