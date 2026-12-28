import { Array, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { LocationList } from "../../../features/locations/list.component.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";
import { locationList, LocationListQuery } from "../../../lib/locations/list.query.js";
import { toPreview } from "../../../lib/locations/preview.js";
import { Feedback } from "../../../ui/Feedback.js";
import { Loading } from "../../../ui/Loading.js";
import { focusSearch } from "../../../ui/Search.js";

const Message = UiSchema.TaggedEnum({ QueryChanged: { query: Schema.String }, QueryCleared: {} });

export const LocationsPage = Html.component({
  name: "LocationsPage",
  queries: { locations: locationList },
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
      Option.match(AsyncResult.value(h.queries.locations), {
        onSome: (locations) =>
          LocationList(h, {
            locations: Array.map(locations, toPreview),
            query,
            onQuery: (query) => Message.QueryChanged({ query }),
            onClear: Message.QueryCleared(),
          }),
        onNone: () =>
          AsyncResult.builder(h.queries.locations)
            .onError(() => Feedback(h, "We couldn’t load the parks. Please refresh the page."))
            .orElse(() => Loading(h, "Loading parks…")),
      }),
    ),
}).pipe(Component.provide(LocationListQuery.layer));
