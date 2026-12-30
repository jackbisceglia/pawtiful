import { Api } from "@pawtiful/core/modules/api/contract";
import { Location, LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Effect, Equal, Match, Option, Schema } from "effect";
import { HttpApiClientError } from "effect/http-api";
import { Command, Component, UiHttpApi, UiSchema } from "effect/ui";

import { ApiClient } from "../../lib/api/service.js";
import { User } from "../../lib/auth/schema.js";
import { ViewerData } from "../../lib/auth/session.query.js";
import { LocationByIdQuery } from "../../lib/locations/by-id.query.js";
import { Routes } from "../../routes/index.js";

class ChangeSavedLocation extends Command.Service<ChangeSavedLocation>()("locations/ChangeSaved", {
  args: { userId: User.fields.id, locationId: LocationId, saved: Schema.Boolean },
  success: Schema.Void,
  error: UiHttpApi.schemas({ api: Api, group: "locations", endpoint: "save" }).error,
  // Saving and removing share a queue, so the API can't apply quick taps out of order.
  mode: "queue",
  group: ["locationId"],
  // Only the park page has a star to tap. The other pages refetch.
  optimistic: ({ userId, locationId, saved }) => [
    LocationByIdQuery.patch({ params: { locationId } }, (location) => ({
      ...location,
      viewer: Option.map(location.viewer, (viewer) => (viewer.userId === userId ? { ...viewer, saved } : viewer)),
    })),
  ],
  invalidates: () => [ViewerData],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const { locations } = yield* ApiClient;

      return Effect.fn("ChangeSavedLocation")(function* ({ locationId, saved }) {
        const request = { params: { locationId } };

        yield* HttpApiClientError.wrap(saved ? locations.save(request) : locations.unsave(request));
      });
    }),
  );
}

type Failure = typeof Failure.Type;
const Failure = Schema.Struct({ location: Location, saved: Schema.Boolean, error: ChangeSavedLocation.error });

const Message = UiSchema.TaggedEnum({
  ChangeRequested: { location: Location, saved: Schema.Boolean },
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
    ChangeRequested: ($, { location, saved }) =>
      Option.match($.props.session, {
        onNone: () => $.model,
        onSome: ({ id: userId }) =>
          $.set({ failure: Option.none() }).run(
            ChangeSavedLocation.make({ userId, locationId: location.id, saved }).pipe(
              Command.match({
                onSuccess: () => Component.noop,
                onFailure: (error) => Message.ChangeFailed({ failure: { location, saved, error } }),
              }),
            ),
          ),
      }),
    ChangeFailed: ($, { failure }) => $.set({ failure: Option.some(failure) }),
  },
  parts: (_, { failure }) => ({ notice: Option.map(failure, failureMessage) }),
});

export const SavedLocationUpdatesLayer = ChangeSavedLocation.layer;
