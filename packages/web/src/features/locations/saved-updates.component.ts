import { Api } from "@pawtiful/core/modules/api/contract";
import { Location, LocationId, type LocationSummary } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Effect, Equal, Match, Option, Order, Record, Result, Schema } from "effect";
import { HttpApiClientError } from "effect/http-api";
import { Command, Component, UiHttpApi, UiSchema } from "effect/ui";

import { ApiClient } from "../../lib/api/service.js";
import { User } from "../../lib/auth/schema.js";
import { LocationByIdQuery } from "../../lib/locations/by-id.query.js";
import { LocationListQuery } from "../../lib/locations/list.query.js";
import { SavedLocationsQuery } from "../../lib/locations/saved.query.js";
import { Routes } from "../../routes/index.js";

const includes = (locations: readonly Location[], locationId: LocationId) =>
  Array.some(locations, ({ id }) => id === locationId);

const applyChange = (locations: readonly Location[], { location, saved }: Change) => {
  if (includes(locations, location.id) === saved) return locations;
  return saved
    ? Array.sortWith(Array.append(locations, location), ({ title }) => title, Order.String)
    : Array.filter(locations, ({ id }) => id !== location.id);
};

type Change = Pick<typeof PendingChange.Type, "location" | "saved">;

class ChangeSavedLocation extends Command.Service<ChangeSavedLocation>()("locations/ChangeSaved", {
  args: { userId: User.fields.id, locationId: LocationId, location: Location, saved: Schema.Boolean },
  success: Schema.Void,
  error: UiHttpApi.schemas({ api: Api, group: "locations", endpoint: "save" }).error,
  // Saving and removing share a queue, so the API can't apply quick taps out of order.
  mode: "queue",
  group: ["locationId"],
  optimistic: ({ userId, locationId, location, saved }) => {
    const patch = (item: LocationSummary) =>
      item.id === locationId && Option.exists(item.viewer, (viewer) => viewer.userId === userId)
        ? { ...item, viewer: Option.some({ userId, saved }) }
        : item;
    return [
      LocationByIdQuery.patch({ params: { locationId } }, patch),
      LocationListQuery.patch({}, (items) => Array.map(items, patch)),
      SavedLocationsQuery.patch({ userId }, (items) => applyChange(items, { location, saved })),
    ];
  },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const { locations } = yield* ApiClient;

      return Effect.fn("ChangeSavedLocation")(function* ({ locationId, saved, userId }) {
        const request = { params: { locationId } };
        const change = saved ? locations.save(request) : locations.unsave(request);

        yield* HttpApiClientError.wrap(change).pipe(
          Effect.catchTag("HttpApiClientError", Effect.fnUntraced(function* (error) {
            if (error.status !== undefined) return yield* error;

            // Without a response, the API may still have applied the change.
            const check = yield* Effect.result(locations.get(request).pipe(Effect.timeout("3 seconds")));
            if (Result.isFailure(check)) return yield* error;
            if (!Option.exists(check.success.viewer, (viewer) => viewer.userId === userId && viewer.saved === saved)) {
              return yield* error;
            }
          })),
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

const PendingChange = Schema.Struct({ count: Schema.Int, location: Location, saved: Schema.Boolean });
type Pending = Record.ReadonlyRecord<LocationId, typeof PendingChange.Type>;

// Effect UI only patches queries that already have a result when the tap occurs.
export const pendingSavedLocations = (items: readonly Location[], pending: Pending) =>
  Array.reduce(Record.values(pending), items, applyChange);

// Cached stars must belong to the confirmed User before they become interactive.
export const savedStatus = (
  location: LocationSummary,
  state: { readonly checkingSession: boolean; readonly userId: Option.Option<User["id"]>; readonly pending: Pending },
) =>
  location.viewer.pipe(
    Option.filter(({ userId }) => state.checkingSession || Option.contains(state.userId, userId)),
    Option.map(({ saved }) => state.pending[location.id]?.saved ?? saved),
  );

const settle = (pending: Pending, locationId: LocationId): Pending => {
  const change = pending[locationId];
  return change && change.count > 1
    ? Record.set(pending, locationId, { ...change, count: change.count - 1 })
    : Record.remove(pending, locationId);
};

// Sits above the pages, so a change outlives the park page it was made on.
export const SavedLocationUpdates = Component.define({
  name: "SavedLocationUpdates",
  props: Schema.Struct({ session: Schema.Option(User), route: Routes, checkingSession: Schema.Boolean }),
  model: Schema.Struct({
    pending: Schema.Record(LocationId, PendingChange),
    failure: Schema.Option(Failure),
  }),
  message: Message,
  shares: {
    value: ({ model, props }) => ({
      pending: model.pending,
      checkingSession: props.checkingSession,
      userId: Option.map(props.session, (user) => user.id),
    }),
    receives: ["ChangeRequested"],
  },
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
        onSome: ({ id: userId }) => {
          const { id: locationId } = location;

          return $.evolve({
            pending: (pending) =>
              Record.set(pending, locationId, { location, saved, count: (pending[locationId]?.count ?? 0) + 1 }),
            failure: Option.none(),
          }).run(
            ChangeSavedLocation.make({ userId, locationId, location, saved }).pipe(
              Command.afterRefetch("Infinity"),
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

export const SavedLocationUpdatesLayer = ChangeSavedLocation.layer;
