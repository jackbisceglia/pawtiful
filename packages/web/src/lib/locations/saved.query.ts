import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect, Option } from "effect";
import { HttpApiClientError } from "effect/http-api";
import { AsyncResult } from "effect/reactivity";
import { Query, UiHttpApi } from "effect/ui";

import { ApiClient, RequestUser } from "../api/service.js";
import { User } from "../auth/schema.js";
import { Session, ViewerData } from "../auth/session.query.js";

const listSaved = UiHttpApi.schemas({ api: Api, group: "locations", endpoint: "listSaved" });

export class SavedLocationsQuery extends Query.Service<SavedLocationsQuery>()("locations/Saved", {
  success: listSaved.success,
  error: listSaved.error,
  args: { userId: User.fields.id },
  tags: [ViewerData],
  staleTime: "1 minute",
  idleTimeToLive: "1 minute",
  persist: false,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const { locations } = yield* ApiClient;

      return Effect.fn("SavedLocations.list")(function* ({ userId }: { readonly userId: User["id"] }) {
        const previous = yield* SavedLocationsQuery.peek({ userId });
        // A confirmed User can still get a 401. Don't loop when the dashboard remounts.
        const rechecked = AsyncResult.builder(previous).onErrorTag("Unauthorized", () => true).orElse(() => false);
        return yield* HttpApiClientError.wrap(locations.listSaved({})).pipe(
          Effect.provideService(RequestUser, Option.some(userId)),
          Effect.tapErrorTag("Unauthorized", () => rechecked ? Effect.void : Session.invalidate()),
        );
      });
    }),
  );
}

export const savedLocations = {
  query: SavedLocationsQuery,
  args: ({ props }: { readonly props: { readonly session: Option.Option<User> } }) =>
    Option.map(props.session, ({ id }) => ({ userId: id })).pipe(Option.getOrUndefined),
  dropPrevious: true,
  restore: false,
} as const;

export type SavedLocationsResult = Query.Result<typeof SavedLocationsQuery>;
