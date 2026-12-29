import { LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Schema, String as Str } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { toPreview } from "../../lib/locations/preview.js";
import { savedStatus } from "../../lib/locations/saved-changes.js";
import { Icon } from "../../ui/Icon.js";
import { focusSearch, matches, NoResults, SearchField } from "../../ui/Search.js";
import { LocationCard } from "./card.component.js";
import { SavedLocationUpdates } from "./saved-updates.component.js";

const Message = UiSchema.TaggedEnum({
  QueryChanged: { query: Schema.String },
  QueryCleared: {},
});

export const LocationList = Html.component({
  name: "LocationList",
  props: Schema.Struct({ directory: Schema.Array(LocationWithViewer) }),
  reads: { viewer: SavedLocationUpdates },
  model: Schema.Struct({ query: Schema.String }),
  message: Message,
}).make({
  init: () => ({ query: "" }),
  update: {
    QueryChanged: ($, { query }) => $.evolve({ query }),
    QueryCleared: ($) => $.evolve({ query: "" }).run(focusSearch),
  },
  view: (h, { query }) => {
    const { directory } = h.props;

    if (directory.length === 0) {
      return h.div.class("card empty").children(h.p.class("p muted").children("There are no parks yet."));
    }

    const words = Str.split(query, /[\s,]+/);
    const shown = Array.filter(directory, (location) => {
      const { name, address } = toPreview(location);
      return Array.every(words, (word) => matches(word, [name, address]));
    });

    return h.div.class("section").children(
      h.div.class("parks__bar").children(
        h.div.class("parks__search").children(
          Icon(h, "search"),
          SearchField(h, {
            id: "parks-search",
            label: "Search parks",
            placeholder: "Search by name or address",
            query,
            onQuery: (query) => Message.QueryChanged({ query }),
          }),
        ),
        // NoResults announces an empty search itself.
        h.p
          .class("parks__count")
          .attr("role", "status")
          .children(shown.length > 0 && `${String(shown.length)} ${shown.length === 1 ? "park" : "parks"}`),
      ),
      shown.length === 0
        ? NoResults(h, { things: "parks", query, onClear: Message.QueryCleared() })
        : h.ul.class("list").children(
            Array.map(shown, (item) => LocationCard(h, item, "h2", savedStatus(item, h.reads.viewer))),
          ),
    );
  },
});
