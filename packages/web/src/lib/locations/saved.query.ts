import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect, Fiber, Option, Ref } from "effect";
import { HttpApiClientError } from "effect/http-api";
import { AsyncResult } from "effect/reactivity";
import { type Query, UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";
import { User } from "../auth/schema.js";
import { Auth } from "../auth/service.js";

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

/** Reads a User’s saved Locations. Provide it once, for the whole app. */
export const SavedLocationsLayer = SavedLocationsQuery.toLayer(
  Effect.gen(function* () {
    const auth = yield* Auth;
    const { locations } = yield* ApiClient;
    const read = HttpApiClientError.wrap(locations.listSaved());

    // The query can't run until the session check names the User, so its first request starts here, beside that check.
    const early = yield* Ref.make(
      (yield* auth.wasSignedIn) ? Option.some(yield* Effect.forkScoped(read)) : Option.none(),
    );
    // Another User may have signed in by the time a slow or failed check ends.
    yield* Ref.set(early, Option.none()).pipe(Effect.delay("5 seconds"), Effect.forkScoped);

    return Effect.fnUntraced(function* () {
      const request = yield* Ref.getAndSet(early, Option.none());

      return yield* Option.match(request, {
        onNone: () => read,
        onSome: (started) => Fiber.join(started).pipe(Effect.catch(() => read)),
      });
    });
  }),
);

export const savedLocations = {
  query: SavedLocationsQuery,
  args: ({ props }: { readonly props: { readonly session: Option.Option<User> } }) =>
    Option.map(props.session, ({ email }) => ({ email })).pipe(Option.getOrUndefined),
  dropPrevious: true,
  restore: false,
} as const;

/** The User’s last loaded saved Locations, kept through a failed refresh unless the session has expired. */
export const lastSavedLocations = (saved: Query.Result<typeof SavedLocationsQuery>) =>
  AsyncResult.builder(saved)
    .onErrorTag("Unauthorized", () => Option.none())
    .orElse(() => AsyncResult.value(saved));
