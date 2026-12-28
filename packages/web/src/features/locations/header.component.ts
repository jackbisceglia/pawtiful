import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Match, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { User } from "../../lib/auth/schema.js";
import { PageHead } from "../../lib/layout/page-head.component.js";
import { savedLocations, SavedLocationsQuery } from "../../lib/locations/saved.query.js";
import { Feedback } from "../../ui/Feedback.js";
import { SaveLocationButton } from "./save.component.js";
import { SavedLocationsError } from "./saved-error.component.js";
import { changeSavedLocation, confirmSavedLocation, SavedLocationUpdates } from "./saved-updates.component.js";

const Message = UiSchema.TaggedEnum({ StarClicked: { saved: Schema.Boolean }, SavedLocationsLoaded: {} });

export const LocationHeader = Html.component({
  name: "LocationHeader",
  props: Schema.Struct({
    locationId: LocationId,
    title: Schema.String,
    meta: Schema.String,
    session: Schema.Option(User),
  }),
  queries: {
    saved: {
      ...savedLocations,
      onChange: (result) =>
        AsyncResult.isSuccess(result) && !result.waiting ? Message.SavedLocationsLoaded() : undefined,
    },
  },
  reads: { updates: SavedLocationUpdates },
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  update: {
    StarClicked: ($, { saved }) =>
      $.send(SavedLocationUpdates, changeSavedLocation({ locationId: $.props.locationId, saved })),
    SavedLocationsLoaded: ($) => {
      const { locationId } = $.props;
      const update = $.reads.updates[locationId];
      if (!update || !AsyncResult.isSuccess($.queries.saved)) return $.model;

      // The write may have committed even if its response never arrived.
      const saved = Array.some($.queries.saved.value, (location) => location.id === locationId);
      return Option.exists(AsyncResult.error(update), (failure) => failure.requested === saved)
        ? $.send(SavedLocationUpdates, confirmSavedLocation({ locationId }))
        : $.model;
    },
  },
  view: (h) => {
    const { locationId, title, meta, session } = h.props;
    if (Option.isNone(session)) return PageHead(h, { title, meta });

    const { saved } = h.queries;
    const update = h.reads.updates[locationId] ?? AsyncResult.initial();
    const action = AsyncResult.builder(saved)
      .onSuccess((locations) =>
        SaveLocationButton(h, {
          title,
          saved: Array.some(locations, (location) => location.id === locationId),
          waiting: update.waiting || saved.waiting,
          onChange: (saved) => Message.StarClicked({ saved }),
        }),
      )
      .orNull();

    return h.div.class("parks__header").children(
      PageHead(h, { title, meta, action }),
      AsyncResult.builder(saved)
        .onError((error, { waiting }) => SavedLocationsError(h, { props: { error, waiting } }))
        .orNull(),
      AsyncResult.builder(update)
        .onError(({ error }) => {
          if (!AsyncResult.isSuccess(saved) || saved.waiting) return null;

          return Feedback(h, Match.value(error).pipe(
            Match.tag("Unauthorized", () => "Sign in again to update My Parks."),
            Match.tag("LocationNotFound", () => "This park is no longer available."),
            Match.tag("HttpApiClientError", () => "We couldn’t update My Parks. Try again."),
            Match.exhaustive,
          ));
        })
        .orNull(),
    );
  },
}).pipe(Component.provide(SavedLocationsQuery.layer));
