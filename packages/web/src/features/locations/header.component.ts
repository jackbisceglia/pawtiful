import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Match, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { User } from "../../lib/auth/schema.js";
import { PageHead } from "../../lib/layout/page-head.component.js";
import { savedLocations, SavedLocationsQuery } from "../../lib/locations/saved.query.js";
import { ariaBoolean } from "../../ui/aria.js";
import { Button } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { SavedLocationsError } from "./saved-error.component.js";
import { changeSavedLocation, SavedLocationUpdates } from "./updates.component.js";

const Message = UiSchema.TaggedEnum({ StarClicked: { saved: Schema.Boolean } });

export const LocationHeader = Html.component({
  name: "LocationHeader",
  props: Schema.Struct({
    locationId: LocationId,
    title: Schema.String,
    meta: Schema.String,
    session: Schema.Option(User),
  }),
  queries: { saved: savedLocations },
  reads: { updates: SavedLocationUpdates },
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  update: {
    StarClicked: ($, { saved }) =>
      $.send(SavedLocationUpdates, changeSavedLocation({ locationId: $.props.locationId, saved })),
  },
  view: (h) => {
    const { locationId, title, meta, session } = h.props;
    if (Option.isNone(session)) return PageHead(h, { title, meta });

    const { saved } = h.queries;
    const update = h.reads.updates[locationId] ?? AsyncResult.initial();
    const action = AsyncResult.builder(saved)
      .onSuccess((locations) => {
        const pressed = Array.some(locations, (location) => location.id === locationId);
        return Button(h, {
          icon: "star",
          size: "sm",
          variant: "ghost",
          ariaLabel: `${title} in My Parks`,
          loading: update.waiting,
          onPress: Message.StarClicked({ saved: !pressed }),
        }).class("parks__star").attr("aria-pressed", ariaBoolean(pressed));
      })
      .orNull();

    return h.div.class("parks__header").children(
      PageHead(h, { title, meta, action }),
      AsyncResult.builder(saved)
        .onError((error, { waiting }) => SavedLocationsError(h, { props: { error, waiting } }))
        .orNull(),
      AsyncResult.builder(update)
        .onError((error) =>
          Feedback(h, Match.value(error).pipe(
            Match.tag("Unauthorized", () => "Sign in again to update My Parks."),
            Match.tag("LocationNotFound", () => "This park is no longer available."),
            Match.tag("HttpApiClientError", () => "We couldn’t update My Parks. Try again."),
            Match.exhaustive,
          )),
        )
        .orNull(),
    );
  },
}).pipe(Component.provide(SavedLocationsQuery.layer));
