import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { User } from "../../lib/auth/schema.js";
import { PageHead } from "../../lib/layout/page-head.component.js";
import { toPreview } from "../../lib/locations/preview.js";
import { lastSavedLocations, savedLocations } from "../../lib/locations/saved.query.js";
import { SaveLocationButton } from "./save.component.js";
import { SavedLocationsError } from "./saved-error.component.js";
import { changeSavedLocation, SavedLocationUpdates } from "./saved-updates.component.js";

const Message = UiSchema.TaggedEnum({ StarClicked: { saved: Schema.Boolean } });

export const LocationHeader = Html.component({
  name: "LocationHeader",
  props: Schema.Struct({ location: Location, session: Schema.Option(User) }),
  queries: { saved: savedLocations },
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  update: {
    StarClicked: ($, { saved }) =>
      $.send(SavedLocationUpdates, changeSavedLocation({ location: $.props.location, saved })),
  },
  view: (h) => {
    const { location, session } = h.props;
    const { name: title, day, address } = toPreview(location);
    const meta = `${day} · ${address}`;
    const header = h.div.class("parks__header");
    if (Option.isNone(session)) return header.children(PageHead(h, { title, meta }));

    return header.children(
      Option.match(lastSavedLocations(h.queries.saved), {
        onNone: () => [
          PageHead(h, { title, meta, action: null }),
          AsyncResult.builder(h.queries.saved)
            .onError((error, { waiting }) => SavedLocationsError(h, { props: { error, waiting } }))
            .orNull(),
        ],
        onSome: (locations) => [
          PageHead(h, {
            title,
            meta,
            action: SaveLocationButton(h, {
              title,
              saved: Array.some(locations, ({ id }) => id === location.id),
              onChange: (saved) => Message.StarClicked({ saved }),
            }),
          }),
        ],
      }),
    );
  },
});
