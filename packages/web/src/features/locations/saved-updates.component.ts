import { Api } from "@pawtiful/core/modules/api/contract";
import { Location, LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Effect, Equal, Layer, Match, Option, Order, Record, Schema } from "effect";
import { HttpApiClientError } from "effect/http-api";
import { Command, Component, UiHttpApi, UiSchema } from "effect/ui";

import { ApiClient } from "../../lib/api/service.js";
import { User } from "../../lib/auth/schema.js";
import { savedLocations, SavedLocationsQuery } from "../../lib/locations/saved.query.js";
import { Routes } from "../../routes/index.js";

const includes = (locations: readonly Location[], locationId: LocationId) =>
  Array.some(locations, ({ id }) => id === locationId);

class ChangeSavedLocation extends Command.Service<ChangeSavedLocation>()("locations/ChangeSaved", {
  args: { email: User.fields.email, locationId: LocationId, location: Location, saved: Schema.Boolean },
  success: Schema.Void,
  error: UiHttpApi.schemas({ api: Api, group: "locations", endpoint: "save" }).error,
  // Saving and removing share a queue, so the API can't apply quick taps out of order.
  mode: "queue",
  group: ["locationId"],
  optimistic: ({ email, location, saved }) => [
    SavedLocationsQuery.patch({ email }, (locations) => {
      if (includes(locations, location.id) === saved) return locations;

      return saved
        ? Array.sortWith(Array.append(locations, location), ({ title }) => title, Order.String)
        : Array.filter(locations, ({ id }) => id !== location.id);
    }),
  ],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const { locations } = yield* ApiClient;

      return Effect.fn("ChangeSavedLocation")(function* ({ locationId, saved }) {
        const request = { params: { locationId } };
        const change = saved ? locations.save(request) : locations.unsave(request);

        const isApplied = locations.listSaved().pipe(
          Effect.timeout("3 seconds"),
          Effect.map((current) => includes(current, locationId) === saved),
          Effect.orElseSucceed(() => false),
        );

        yield* HttpApiClientError.wrap(change).pipe(
          Effect.catchTag("HttpApiClientError", (error) =>
            // Without a response, the API may still have applied the change.
            Effect.flatMap(error.status === undefined ? isApplied : Effect.succeed(false), (applied) =>
              applied ? Effect.void : Effect.fail(error),
            ),
          ),
        );
      });
    }),
  );
}

type Failure = typeof Failure.Type;
const Failure = Schema.Struct({ location: Location, saved: Schema.Boolean, error: ChangeSavedLocation.error });

const Message = UiSchema.TaggedEnum({
  ChangeRequested: { location: Location, saved: Schema.Boolean },
  ChangeSucceeded: { locationId: LocationId },
  ChangeFailed: { failure: Failure },
  SessionChanged: {},
  PageChanged: {},
});

export const changeSavedLocation = Message.ChangeRequested;

const failureMessage = ({ location: { title }, saved, error }: Failure) =>
  Match.value(error).pipe(
    Match.tag("Unauthorized", () => "Sign in again to update My Parks."),
    Match.tag("LocationNotFound", () => `${title} is no longer available.`),
    Match.tag("HttpApiClientError", () => `We couldn’t ${saved ? "save" : "remove"} ${title}. Please try again.`),
    Match.exhaustive,
  );

type Pending = Record.ReadonlyRecord<LocationId, number>;
const settle = (pending: Pending, locationId: LocationId): Pending => {
  const left = (pending[locationId] ?? 0) - 1;

  return left > 0 ? Record.set(pending, locationId, left) : Record.remove(pending, locationId);
};

// Sits above the pages, so a change outlives the park page it was made on.
export const SavedLocationUpdates = Component.define({
  name: "SavedLocationUpdates",
  props: Schema.Struct({ session: Schema.Option(User), route: Routes }),
  // Start as soon as the session resolves, even if the public parks are still loading.
  queries: {
    saved: {
      ...savedLocations,
      args: ({ props }) => props.route._tag === "Profile" ? undefined : savedLocations.args({ props }),
    },
  },
  model: Schema.Struct({
    pending: Schema.Record(LocationId, Schema.Int),
    failure: Schema.Option(Failure),
  }),
  message: Message,
  shares: { value: () => null, receives: ["ChangeRequested"] },
  restore: false,
}).make({
  init: () => ({ pending: {}, failure: Option.none() }),
  onPropsChange: (props, previous) => {
    if (!Equal.equals(props.session, previous.session)) return Message.SessionChanged();
    return Equal.equals(props.route, previous.route) ? undefined : Message.PageChanged();
  },
  update: {
    SessionChanged: ($) => $.set({ pending: {}, failure: Option.none() }).run(Command.interrupt(ChangeSavedLocation)),
    PageChanged: ($) => $.evolve({ failure: Option.none() }),
    ChangeRequested: ($, { location, saved }) =>
      Option.match($.props.session, {
        onNone: () => $.model,
        onSome: ({ email }) => {
          const { id: locationId } = location;

          return $.evolve({
            pending: (pending) => Record.set(pending, locationId, (pending[locationId] ?? 0) + 1),
            failure: Option.none(),
          }).run(
            ChangeSavedLocation.make({ email, locationId, location, saved }).pipe(
              Command.match({
                onSuccess: () => Message.ChangeSucceeded({ locationId }),
                onFailure: (error) => Message.ChangeFailed({ failure: { location, saved, error } }),
              }),
            ),
          );
        },
      }),
    ChangeSucceeded: ($, { locationId }) => $.evolve({ pending: (pending) => settle(pending, locationId) }),
    ChangeFailed: ($, { failure }) => {
      const { id } = failure.location;
      const pending = settle($.model.pending, id);

      // A later tap is still on its way, so this failure no longer decides the outcome.
      return Record.has(pending, id)
        ? $.evolve({ pending })
        : $.set({ pending, failure: Option.some(failure) });
    },
  },
  parts: (_, { failure }) => ({ notice: Option.map(failure, failureMessage) }),
});

export const SavedLocationUpdatesLayer = Layer.merge(ChangeSavedLocation.layer, SavedLocationsQuery.layer);
