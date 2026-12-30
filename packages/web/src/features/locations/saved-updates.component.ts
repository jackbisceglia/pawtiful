import { Api } from "@pawtiful/core/modules/api/contract";
import { Location, LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Effect, Equal, Match, Option, Order, Schema, Struct } from "effect";
import { HttpApiClientError } from "effect/http-api";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiHttpApi, UiSchema } from "effect/ui";

import { ApiClient } from "../../lib/api/service.js";
import { User } from "../../lib/auth/schema.js";
import { Session, ViewerData } from "../../lib/auth/session.query.js";
import { LocationByIdQuery } from "../../lib/locations/by-id.query.js";
import { SavedLocationsQuery } from "../../lib/locations/saved.query.js";
import { Routes } from "../../routes/index.js";

const byTitle = Order.Struct({ title: Order.String, id: Order.String });

class ChangeSavedLocation extends Command.Service<ChangeSavedLocation>()("locations/ChangeSaved", {
  args: { userId: User.fields.id, locationId: LocationId, location: Location, saved: Schema.Boolean },
  success: Schema.Void,
  error: UiHttpApi.schemas({ api: Api, group: "locations", endpoint: "save" }).error,
  // Saving and removing share a queue, so the API can't apply quick taps out of order.
  mode: "queue",
  group: ["locationId"],
  optimistic: (change) => [
    LocationByIdQuery.patch(
      { params: { locationId: change.locationId } },
      Struct.evolve({ viewer: Option.map(Struct.evolve({ saved: () => change.saved })) }),
    ),
    SavedLocationsQuery.patch({ userId: change.userId }, (items) => {
      const matches = (item: Location) => item.id === change.locationId;
      if (Array.some(items, matches) === change.saved) return items;

      return change.saved
        ? Array.sort(Array.append(items, change.location), byTitle)
        : Array.filter(items, (item) => !matches(item));
    }),
  ],
  invalidates: () => [ViewerData],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const { locations } = yield* ApiClient;

      return Effect.fn("ChangeSavedLocation")(function* (change) {
        // A tap may have waited behind a request from a session that just ended.
        const session = yield* Session.peek({});
        if (session.waiting || !AsyncResult.isSuccess(session) || !Option.exists(session.value, (user) => user.id === change.userId)) {
          return yield* Effect.interrupt;
        }

        const request = { query: { expectedUserId: change.userId }, params: { locationId: change.locationId } };

        yield* HttpApiClientError.wrap(change.saved ? locations.save(request) : locations.unsave(request)).pipe(
          Effect.tapErrorTag("Unauthorized", () => Session.invalidate()),
        );
      });
    }),
  );
}

type Failure = typeof Failure.Type;
const Failure = Schema.Struct({ location: Location, saved: Schema.Boolean, error: ChangeSavedLocation.error });

const Message = UiSchema.TaggedEnum({
  ChangeRequested: { userId: User.fields.id, location: Location, saved: Schema.Boolean },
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

// Sits above the pages, so a change outlives the park page it was made on.
export const SavedLocationUpdates = Component.define({
  name: "SavedLocationUpdates",
  props: Schema.Struct({ session: Schema.Option(User), route: Routes, checkingSession: Schema.Boolean }),
  model: Schema.Struct({ failure: Schema.Option(Failure) }),
  message: Message,
  shares: {
    value: ({ props }) => ({
      checkingSession: props.checkingSession,
      userId: Option.map(props.session, (user) => user.id),
    }),
    receives: ["ChangeRequested"],
  },
  restore: false,
}).make({
  init: () => ({ failure: Option.none() }),
  onPropsChange: (props, previous) => {
    if (!Equal.equals(props.session, previous.session)) return Message.SessionChanged();
    return Equal.equals(props.route, previous.route) ? undefined : Message.PageChanged();
  },
  update: {
    SessionChanged: ($) => $.set({ failure: Option.none() }).run(Command.interrupt(ChangeSavedLocation)),
    PageChanged: ($) => $.set({ failure: Option.none() }),
    ChangeRequested: ($, { location, saved, userId }) => {
      if (!Option.exists($.props.session, (user) => user.id === userId)) return $.model;
      return $.set({ failure: Option.none() }).run(
        ChangeSavedLocation.make({ userId, locationId: location.id, location, saved }).pipe(
          Command.match({
            onSuccess: () => Component.noop,
            onFailure: (error) => Message.ChangeFailed({ failure: { location, saved, error } }),
          }),
        ),
      );
    },
    ChangeFailed: ($, { failure }) => Match.value(failure.error).pipe(
      Match.tag("Unauthorized", () => $.run(Command.interrupt(ChangeSavedLocation))),
      Match.orElse(() => $.set({ failure: Option.some(failure) })),
    ),
  },
  parts: (_, { failure }) => ({ notice: Option.map(failure, failureMessage) }),
});

export const SavedLocationUpdatesLayer = ChangeSavedLocation.layer;
