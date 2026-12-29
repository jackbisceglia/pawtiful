import { Api } from "@pawtiful/core/modules/api/contract";
import { LocationId, type LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Effect, Equal, Match, Option, Record, Result, Schema } from "effect";
import { HttpApiClientError } from "effect/http-api";
import { Command, Component, UiHttpApi, UiSchema } from "effect/ui";

import { ApiClient } from "../../lib/api/service.js";
import { User } from "../../lib/auth/schema.js";
import { LocationByIdQuery } from "../../lib/locations/by-id.query.js";
import { LocationListQuery } from "../../lib/locations/list.query.js";
import {
  applyToSaved,
  applyToViewer,
  enqueue,
  PendingChanges,
  SavedChange,
  settle,
} from "../../lib/locations/saved-changes.js";
import { SavedLocationsQuery } from "../../lib/locations/saved.query.js";
import { Routes } from "../../routes/index.js";

const ChangeArgs = Schema.Struct({
  ...SavedChange.fields,
  userId: User.fields.id,
  locationId: LocationId,
});

const patches = (change: typeof ChangeArgs.Type) => {
  const { userId, locationId } = change;
  const patch = (item: LocationWithViewer) => applyToViewer(item, userId, change);

  return [
    LocationByIdQuery.patch({ params: { locationId } }, patch),
    LocationListQuery.patch({}, (items) => Array.map(items, patch)),
    SavedLocationsQuery.patch({ userId }, (items) => applyToSaved(items, change)),
  ];
};

class ChangeSavedLocation extends Command.Service<ChangeSavedLocation>()("locations/ChangeSaved", {
  args: ChangeArgs,
  success: Schema.Void,
  error: UiHttpApi.schemas({ api: Api, group: "locations", endpoint: "save" }).error,
  // Saving and removing share a queue, so the API can't apply quick taps out of order.
  mode: "queue",
  group: ["locationId"],
  optimistic: patches,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const { locations } = yield* ApiClient;

      return Effect.fn("ChangeSavedLocation")(function* ({ locationId, saved, userId }) {
        const request = { params: { locationId } };
        const change = saved ? locations.save(request) : locations.unsave(request);

        // Without a response, the API may still have applied the change.
        const verify = Effect.fnUntraced(function* (error: HttpApiClientError.HttpApiClientError) {
          if (error.status !== undefined) return yield* error;

          const check = yield* Effect.result(locations.get(request).pipe(Effect.timeout("3 seconds")));
          if (Result.isFailure(check)) return yield* error;

          const applied = Option.exists(check.success.viewer, (viewer) =>
            viewer.userId === userId && viewer.saved === saved,
          );
          if (!applied) return yield* error;
        });

        yield* HttpApiClientError.wrap(change).pipe(Effect.catchTag("HttpApiClientError", verify));
      });
    }),
  );
}

type Failure = typeof Failure.Type;
const Failure = Schema.Struct({ ...SavedChange.fields, error: ChangeSavedLocation.error });

const Message = UiSchema.TaggedEnum({
  ChangeRequested: SavedChange.fields,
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

const save = (userId: User["id"], change: typeof SavedChange.Type) => {
  const { location, saved } = change;
  const locationId = location.id;

  return ChangeSavedLocation.make({ userId, locationId, location, saved }).pipe(
    Command.afterRefetch("Infinity"),
    Command.match({
      onSuccess: () => Message.ChangeSucceeded({ locationId }),
      onFailure: (error) => Message.ChangeFailed({ failure: { location, saved, error } }),
    }),
  );
};

// Sits above the pages, so a change outlives the park page it was made on.
export const SavedLocationUpdates = Component.define({
  name: "SavedLocationUpdates",
  props: Schema.Struct({ session: Schema.Option(User), route: Routes, checkingSession: Schema.Boolean }),
  model: Schema.Struct({
    pending: PendingChanges,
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
    ChangeRequested: ($, { location, saved }) => {
      const { session } = $.props;
      if (Option.isNone(session)) return $.model;

      const change = { location, saved };
      return $.evolve({
        pending: (pending) => enqueue(pending, change),
        failure: Option.none(),
      }).run(save(session.value.id, change));
    },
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
