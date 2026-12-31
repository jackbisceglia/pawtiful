import { LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import { Option, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { PageHead } from "../../lib/layout/page-head.component.js";
import { toPreview } from "../../lib/locations/preview.js";
import { savedStatus } from "../../lib/locations/saved-status.js";
import { Button } from "../../ui/Button.js";
import { SaveLocationButton } from "./save.component.js";
import { changeSavedLocation, SavedLocationUpdates } from "./saved-updates.component.js";

const Message = UiSchema.TaggedEnum({ StarClicked: { saved: Schema.Boolean }, DetailsPressed: {} });

const LocationHeaderEvents = UiSchema.TaggedEnum({ DetailsRequested: {} });

export const LocationHeader = Html.component({
  name: "LocationHeader",
  props: Schema.Struct({ location: LocationWithViewer, detailsId: Schema.String }),
  reads: { viewer: SavedLocationUpdates },
  model: Schema.Struct({}),
  message: Message,
  events: LocationHeaderEvents,
}).make({
  init: () => ({}),
  update: {
    StarClicked: ($, { saved }) =>
      $.send(SavedLocationUpdates, changeSavedLocation({ location: $.props.location, saved })),
    DetailsPressed: ($) => $.emit(LocationHeaderEvents.DetailsRequested()),
  },
  view: (h) => {
    const { location, detailsId } = h.props;
    const { name: title, address: meta } = toPreview(location);
    const saved = savedStatus(location, h.reads.viewer);

    const DetailsButton = Button(h, {
      variant: "ghost",
      icon: "info",
      ariaLabel: `About ${title}`,
      onPress: Message.DetailsPressed(),
    }).class("parks__control").attrs({ "aria-haspopup": "dialog", "data-final-focus": detailsId });

    return h.div.class("parks__header").children(
      PageHead(h, {
        title,
        meta,
        action: h.div.class("parks__controls").children(
          DetailsButton,
          Option.match(saved, {
            onNone: () => null,
            onSome: (saved) =>
              SaveLocationButton(h, {
                title,
                disabled: h.reads.viewer.checkingSession,
                saved,
                onChange: (saved) => Message.StarClicked({ saved }),
              }),
          }),
        ),
      }),
    );
  },
});
