import { Array, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { LocationList } from "../../../features/locations/list.component.js";
import { User } from "../../../lib/auth/schema.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";
import { locationList } from "../../../lib/locations/list.query.js";
import { toPreview } from "../../../lib/locations/preview.js";
import { buttonClass } from "../../../ui/Button.js";
import { Feedback } from "../../../ui/Feedback.js";
import { focusSearch } from "../../../ui/Search.js";
import { Routes } from "../../index.js";

const Message = UiSchema.TaggedEnum({ QueryChanged: { query: Schema.String }, QueryCleared: {} });

export const LocationsPage = Html.component({
  name: "LocationsPage",
  props: Schema.Struct({ session: Schema.Option(User) }),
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
      Option.exists(h.props.session, (user) => user.canCreateLocation === true) &&
        h.a.class("parks__add", buttonClass()).attr("href", Routes.AddPark.href()).children("Add park"),
      AsyncResult.builder(h.queries.locations)
        .onSuccess((locations) =>
          LocationList(h, {
            locations: Array.map(locations, toPreview),
            query,
            onQuery: (query) => Message.QueryChanged({ query }),
            onClear: Message.QueryCleared(),
          }),
        )
        .onError(() => Feedback(h, "We couldn’t load the parks. Please refresh the page."))
        .orElse(() => h.p.attr("role", "status").children("Loading parks…")),
    ),
});
