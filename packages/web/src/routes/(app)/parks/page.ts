import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { PageHead } from "../../../features/layout/page-head.component.js";
import { LocationList } from "../../../features/locations/list.component.js";
import { Locations } from "../../../lib/locations/preview.js";

const Message = UiSchema.TaggedEnum({ QueryChanged: { query: Schema.String } });

export const LocationsPage = Html.component({
  name: "LocationsPage",
  model: Schema.Struct({ query: Schema.String }),
  message: Message,
}).make({
  init: () => ({ query: "" }),
  update: { QueryChanged: ($, { query }) => $.evolve({ query }) },
  view: (h, { query }) =>
    h.main.class("page").children(
      PageHead(h, { title: "Parks" }),
      LocationList(h, { locations: Locations, query, onQuery: (query) => Message.QueryChanged({ query }) }),
    ),
});
