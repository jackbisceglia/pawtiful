import { Api } from "@pawtiful/core/modules/api/contract";
import { Option } from "effect";
import { type Query, UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";
import { User } from "../auth/schema.js";
import { ViewerData } from "../auth/session.query.js";

export class SavedLocationsQuery extends UiHttpApi.QueryService<SavedLocationsQuery>()("locations/Saved", {
  api: Api,
  client: ApiClient,
  group: "locations",
  endpoint: "listSaved",
  // Partition the browser cache by User. Only the session cookie goes to the server.
  args: { userId: User.fields.id },
  request: () => ({}),
  tags: [ViewerData],
  staleTime: 0,
  idleTimeToLive: "1 minute",
  persist: false,
}) {}

export const savedLocations = {
  query: SavedLocationsQuery,
  args: ({ props }: { readonly props: { readonly session: Option.Option<User> } }) =>
    Option.map(props.session, ({ id }) => ({ userId: id })).pipe(Option.getOrUndefined),
  dropPrevious: true,
  restore: false,
} as const;

export type SavedLocationsResult = Query.Result<typeof SavedLocationsQuery>;
