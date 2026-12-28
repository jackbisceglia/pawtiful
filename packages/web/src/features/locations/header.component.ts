import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { User } from "../../lib/auth/schema.js";
import { PageHead } from "../../lib/layout/page-head.component.js";
import { toPreview } from "../../lib/locations/preview.js";
import { lastSavedLocations, savedLocations, SavedLocationsQuery } from "../../lib/locations/saved.query.js";
import { Button } from "../../ui/Button.js";
import { AboutLocation } from "./about.component.js";
import { SaveLocationButton } from "./save.component.js";
import { SavedLocationsError } from "./saved-error.component.js";
import { changeSavedLocation, SavedLocationUpdates } from "./saved-updates.component.js";

const Message = UiSchema.TaggedEnum({
  StarClicked: { saved: Schema.Boolean },
  InfoPressed: {},
  AboutClosed: {},
});

export const LocationHeader = Html.component({
  name: "LocationHeader",
  props: Schema.Struct({ location: Location, session: Schema.Option(User) }),
  queries: { saved: savedLocations },
  model: Schema.Struct({ about: Schema.Boolean }),
  message: Message,
}).make({
  init: () => ({ about: false }),
  update: {
    StarClicked: ($, { saved }) =>
      $.send(SavedLocationUpdates, changeSavedLocation({ location: $.props.location, saved })),
    InfoPressed: ($) => $.set({ about: true }),
    AboutClosed: ($) => $.set({ about: false }),
  },
  view: (h, { about }) => {
    const { location, session } = h.props;
    const { name: title, address: meta } = toPreview(location);
    const saved = lastSavedLocations(h.queries.saved);

    const star = Option.map(saved, (locations) =>
      SaveLocationButton(h, {
        title,
        saved: Array.some(locations, ({ id }) => id === location.id),
        onChange: (saved) => Message.StarClicked({ saved }),
      }),
    );
    const info = Button(h, {
      variant: "ghost",
      size: "sm",
      icon: "info",
      ariaLabel: `About ${title}`,
      onPress: Message.InfoPressed(),
    }).class("parks__info");

    return h.div.class("parks__header").children(
      PageHead(h, {
        title,
        meta,
        action: h.div
          .class("parks__actions", Option.isNone(session) && "parks__actions--public")
          .children(Option.getOrNull(star), info),
      }),
      Option.isNone(saved) &&
        AsyncResult.builder(h.queries.saved)
          .onError((error, { waiting }) => SavedLocationsError(h, { props: { error, waiting } }))
          .orNull(),
      AboutLocation(h, { location, open: about, onClose: Message.AboutClosed() }),
    );
  },
}).pipe(Component.provide(SavedLocationsQuery.layer));
