import { Api } from "@pawtiful/core/modules/api/contract";
import { Option } from "effect";
import { UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";
import { User } from "../auth/schema.js";

export class SavedLocationsQuery extends UiHttpApi.QueryService<SavedLocationsQuery>()("locations/Saved", {
  api: Api,
  client: ApiClient,
  group: "locations",
  endpoint: "listSaved",
  // Partition the browser cache by User. Only the session cookie goes to the server.
  args: { email: User.fields.email },
  request: () => ({}),
  staleTime: 0,
  idleTimeToLive: 0,
  persist: false,
}) {}

export const savedLocations = {
  query: SavedLocationsQuery,
  args: ({ props }: { readonly props: { readonly session: Option.Option<User> } }) =>
    Option.map(props.session, ({ email }) => ({ email })).pipe(Option.getOrUndefined),
  dropPrevious: true,
  restore: false,
} as const;
