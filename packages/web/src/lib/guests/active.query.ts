import { Api } from "@pawtiful/core/modules/api/contract";
import { Option } from "effect";
import { type Query, UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";
import { User } from "../auth/schema.js";
import { ViewerData } from "../auth/session.query.js";

export class ActiveGuestsQuery extends UiHttpApi.QueryService<ActiveGuestsQuery>()("guests/Active", {
  api: Api,
  client: ApiClient,
  group: "guests",
  endpoint: "list",
  // Partition the browser cache by User. Only the session cookie goes to the server.
  args: { userId: User.fields.id },
  request: () => ({ query: { status: "active" as const } }),
  tags: [ViewerData],
  staleTime: "1 minute",
  persist: false,
}) {}

export const activeGuests = {
  query: ActiveGuestsQuery,
  args: ({ props }: { readonly props: { readonly session: Option.Option<User> } }) =>
    Option.map(props.session, ({ id }) => ({ userId: id })).pipe(Option.getOrUndefined),
  dropPrevious: true,
  restore: false,
} as const;

export type ActiveGuestsResult = Query.Result<typeof ActiveGuestsQuery>;
