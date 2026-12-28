import { Api } from "@pawtiful/core/modules/api/contract";
import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Boolean, Equal, Layer, Option, Record, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiHttpApi, UiSchema } from "effect/ui";

import { ApiClient } from "../../lib/api/service.js";
import { User } from "../../lib/auth/schema.js";
import { SavedLocationsQuery } from "../../lib/locations/saved.query.js";

const SavedLocations = {
  api: Api,
  client: ApiClient,
  group: "locations",
  invalidates: () => [SavedLocationsQuery],
} as const;

class SaveLocation extends UiHttpApi.CommandService<SaveLocation>()("locations/Save", {
  ...SavedLocations,
  endpoint: "save",
}) {}

class UnsaveLocation extends UiHttpApi.CommandService<UnsaveLocation>()("locations/Unsave", {
  ...SavedLocations,
  endpoint: "unsave",
}) {}

const UpdateFailure = Schema.Struct({ requested: Schema.Boolean, error: SaveLocation.error });

const Message = UiSchema.TaggedEnum({
  ChangeRequested: { locationId: LocationId, saved: Schema.Boolean },
  UpdateSucceeded: { locationId: LocationId },
  UpdateFailed: { locationId: LocationId, failure: UpdateFailure },
  SessionChanged: {},
  LocationChanged: {},
});

export const changeSavedLocation = Message.ChangeRequested;
export const confirmSavedLocation = Message.UpdateSucceeded;

// The layout keeps a save alive when the User goes straight to Home.
export const SavedLocationUpdates = Component.define({
  name: "SavedLocationUpdates",
  props: Schema.Struct({ session: Schema.Option(User), activeLocationId: Schema.UndefinedOr(LocationId) }),
  model: Schema.Record(LocationId, AsyncResult.Schema({ error: UpdateFailure })),
  message: Message,
  shares: { value: ({ model }) => model, receives: ["ChangeRequested", "UpdateSucceeded"] },
  restore: false,
}).make({
  init: () => ({}),
  onPropsChange: (props, previous) => {
    if (!Equal.equals(props.session, previous.session)) return Message.SessionChanged();
    return props.activeLocationId === previous.activeLocationId ? undefined : Message.LocationChanged();
  },
  update: {
    SessionChanged: ($) => $.set({}).run(Command.interrupt(SaveLocation), Command.interrupt(UnsaveLocation)),
    // Only pending writes follow the User between pages.
    LocationChanged: ($) => Record.filter($.model, (update) => update.waiting),
    ChangeRequested: ($, { locationId, saved }) => {
      if (Option.isNone($.props.session) || $.model[locationId]?.waiting) return $.model;

      const args = { params: { locationId } };
      const result = Command.match({
        onSuccess: () => Message.UpdateSucceeded({ locationId }),
        onFailure: (error: typeof SaveLocation.error.Type) =>
          Message.UpdateFailed({ locationId, failure: { requested: saved, error } }),
      });
      const command = Boolean.match(saved, {
        onTrue: () => SaveLocation.make(args).pipe(result, Command.afterRefetch("10 seconds")),
        onFalse: () => UnsaveLocation.make(args).pipe(result, Command.afterRefetch("10 seconds")),
      });

      return $.set(Record.set($.model, locationId, AsyncResult.initial(true))).run(command);
    },
    UpdateSucceeded: ($, { locationId }) => Record.remove($.model, locationId),
    UpdateFailed: ($, { locationId, failure }) => Record.set($.model, locationId, AsyncResult.fail(failure)),
  },
});

export const SavedLocationUpdatesLayer = Layer.merge(SaveLocation.layer, UnsaveLocation.layer);
