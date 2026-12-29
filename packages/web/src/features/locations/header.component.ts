import { LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import { Option, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { PageHead } from "../../lib/layout/page-head.component.js";
import { toPreview } from "../../lib/locations/preview.js";
import { savedStatus } from "../../lib/locations/saved-changes.js";
import { SaveLocationButton } from "./save.component.js";
import { changeSavedLocation, SavedLocationUpdates } from "./saved-updates.component.js";

const Message = UiSchema.TaggedEnum({ StarClicked: { saved: Schema.Boolean } });

export const LocationHeader = Html.component({
  name: "LocationHeader",
  props: Schema.Struct({ location: LocationWithViewer }),
  reads: { viewer: SavedLocationUpdates },
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  update: {
    StarClicked: ($, { saved }) =>
      $.send(SavedLocationUpdates, changeSavedLocation({ location: $.props.location, saved })),
  },
  view: (h) => {
    const { location } = h.props;
    const { name: title, day, address } = toPreview(location);
    const meta = `${day} · ${address}`;
    const saved = savedStatus(location, h.reads.viewer);

    return h.div.class("parks__header").children(
      Option.match(saved, {
        onNone: () => PageHead(h, { title, meta }),
        onSome: (saved) => PageHead(h, {
          title,
          meta,
          action: SaveLocationButton(h, {
            title,
            disabled: h.reads.viewer.checkingSession,
            saved,
            onChange: (saved) => Message.StarClicked({ saved }),
          }),
        }),
      }),
    );
  },
});
