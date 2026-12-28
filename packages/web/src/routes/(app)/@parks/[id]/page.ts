import { Array, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Schedule } from "../../../../features/locations/schedule.component.js";
import { User } from "../../../../lib/auth/schema.js";
import { PageHead } from "../../../../lib/layout/page-head.component.js";
import { locationList, LocationListQuery } from "../../../../lib/locations/list.query.js";
import { toPreview } from "../../../../lib/locations/preview.js";
import { buttonClass } from "../../../../ui/Button.js";
import { Feedback } from "../../../../ui/Feedback.js";
import { Icon } from "../../../../ui/Icon.js";
import { Loading } from "../../../../ui/Loading.js";
import { focusSearch } from "../../../../ui/Search.js";
import { Routes } from "../../../index.js";

const Message = UiSchema.TaggedEnum({ QueryChanged: { query: Schema.String }, QueryCleared: {} });

export const LocationPage = Html.component({
  name: "LocationPage",
  props: Schema.Struct({ id: Schema.String, session: Schema.Option(User) }),
  queries: { locations: locationList },
  model: Schema.Struct({ query: Schema.String }),
  message: Message,
}).make({
  init: () => ({ query: "" }),
  head: () => [Head.title("Park schedule")],
  update: {
    QueryChanged: ($, { query }) => $.evolve({ query }),
    QueryCleared: ($) => $.set({ query: "" }).run(focusSearch),
  },
  view: (h, { query }) => {
    const { id, session } = h.props;
    const page = h.main.class("page");

    return AsyncResult.builder(h.queries.locations)
      .onSuccess((locations) =>
        Option.match(Array.findFirst(locations, (location) => location.id === id).pipe(Option.map(toPreview)), {
          onNone: () =>
            page.children(
              PageHead(h, { title: "Park not found", meta: "We couldn’t find a park with that link." }),
            ),
          onSome: ({ name, day, address, events }) =>
            page.children(
              PageHead(h, {
                title: name,
                meta: `${day} · ${address}`,
                action: h.a
                  .class("btn--sky", buttonClass({ variant: "secondary" }))
                  .attr("href", Routes.Flyer.href({ params: { id } }))
                  .children(Icon(h, "printer"), h.span.children("Print flyer")),
              }),
              Schedule(h, {
                events,
                signedIn: Option.isSome(session),
                query,
                onQuery: (query) => Message.QueryChanged({ query }),
                onClear: Message.QueryCleared(),
              }),
            ),
        }),
      )
      .onError(() =>
        page.children(
          PageHead(h, { title: "Park" }),
          Feedback(h, "We couldn’t load the park. Please refresh the page."),
        ),
      )
      .orElse(() => page.children(PageHead(h, { title: "Park" }), Loading(h, "Loading park…")));
  },
}).pipe(Component.provide(LocationListQuery.layer));
