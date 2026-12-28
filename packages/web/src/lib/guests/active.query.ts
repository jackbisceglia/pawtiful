import { Api } from "@pawtiful/core/modules/api/contract";
import { Option } from "effect";
import { UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";
import { User } from "../auth/schema.js";

export class ActiveGuestsQuery extends UiHttpApi.QueryService<ActiveGuestsQuery>()("guests/Active", {
  api: Api,
  client: ApiClient,
  group: "guests",
  endpoint: "list",
  // Partition the browser cache by User. Only the session cookie goes to the server.
  args: { email: User.fields.email },
  request: () => ({ query: { status: "active" as const } }),
  staleTime: "1 minute",
  persist: false,
}) {}

export const activeGuests = {
  query: ActiveGuestsQuery,
  args: ({ props }: { readonly props: { readonly session: Option.Option<User> } }) =>
    Option.map(props.session, ({ email }) => ({ email })).pipe(Option.getOrUndefined),
  dropPrevious: true,
  restore: false,
} as const;
