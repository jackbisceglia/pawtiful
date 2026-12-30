import { LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import { Option, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { User } from "../../lib/auth/schema.js";
import { PageHead } from "../../lib/layout/page-head.component.js";
import { toPreview } from "../../lib/locations/preview.js";
import { savedViewer } from "../../lib/locations/saved-status.js";
import { SaveLocationButton } from "./save.component.js";
import { changeSavedLocation, SavedLocationUpdates } from "./saved-updates.component.js";

const Message = UiSchema.TaggedEnum({ StarClicked: { userId: User.fields.id, saved: Schema.Boolean } });

export const LocationHeader = Html.component({
  name: "LocationHeader",
  props: Schema.Struct({ location: LocationWithViewer }),
  reads: { viewer: SavedLocationUpdates },
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  update: {
    StarClicked: ($, { saved, userId }) =>
      $.send(SavedLocationUpdates, changeSavedLocation({ location: $.props.location, userId, saved })),
  },
  view: (h) => {
    const { location } = h.props;
    const { name: title, address: meta } = toPreview(location);
    const viewer = savedViewer(location, h.reads.viewer);

    return h.div.class("parks__header").children(
      Option.match(viewer, {
        onNone: () => PageHead(h, { title, meta }),
        onSome: ({ userId, saved }) => PageHead(h, {
          title,
          meta,
          action: SaveLocationButton(h, {
            title,
            disabled: h.reads.viewer.checkingSession,
            saved,
            onChange: (saved) => Message.StarClicked({ saved, userId }),
          }),
        }),
      }),
    );
  },
});
