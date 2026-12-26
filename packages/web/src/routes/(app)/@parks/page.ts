import { Schema } from "effect";
import { Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { LocationList } from "../../../features/locations/list.component.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";
import { Locations } from "../../../lib/locations/preview.js";
import { focusSearch } from "../../../ui/Search.js";

const Message = UiSchema.TaggedEnum({ QueryChanged: { query: Schema.String }, QueryCleared: {} });

export const LocationsPage = Html.component({
  name: "LocationsPage",
  model: Schema.Struct({ query: Schema.String }),
  message: Message,
}).make({
  init: () => ({ query: "" }),
  head: () => [Head.title("Parks")],
  update: {
    QueryChanged: ($, { query }) => $.evolve({ query }),
    QueryCleared: ($) => $.set({ query: "" }).run(focusSearch),
  },
  view: (h, { query }) =>
    h.main.class("page").children(
      PageHead(h, { title: "Parks" }),
      LocationList(h, {
        locations: Locations,
        query,
        onQuery: (query) => Message.QueryChanged({ query }),
        onClear: Message.QueryCleared(),
      }),
    ),
});
