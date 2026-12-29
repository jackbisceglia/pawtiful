import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { LocationHeader } from "../../../../features/locations/header.component.js";
import { Schedule } from "../../../../features/locations/schedule.component.js";
import { User } from "../../../../lib/auth/schema.js";
import { PageHead, PendingPageHead } from "../../../../lib/layout/page-head.component.js";
import { LocationByIdQuery } from "../../../../lib/locations/by-id.query.js";
import { toPreview } from "../../../../lib/locations/preview.js";
import { savedLocations } from "../../../../lib/locations/saved.query.js";
import { Feedback } from "../../../../ui/Feedback.js";
import { Loading } from "../../../../ui/Loading.js";
import { MatchQueryState } from "../../../../ui/MatchQueryState.js";
import { focusSearch } from "../../../../ui/Search.js";
import { NotFound } from "./not-found.component.js";

const Message = UiSchema.TaggedEnum({ QueryChanged: { query: Schema.String }, QueryCleared: {} });

export const LocationPage = Html.component({
  name: "LocationPage",
  props: Schema.Struct({ id: LocationId, session: Schema.Option(User) }),
  queries: {
    location: { query: LocationByIdQuery, args: ({ props: { id } }) => ({ params: { locationId: id } }) },
    saved: savedLocations,
  },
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
    const { session } = h.props;
    const page = h.main.class("page");

    return AsyncResult.builder(h.queries.location)
      // Comes first, because MatchQueryState would keep showing a park that has since been removed.
      .onErrorTag("LocationNotFound", () => NotFound(h, {}))
      .orElse(() =>
        MatchQueryState(h.queries.location, {
          onInitial: () => page.children(PendingPageHead(h), Loading(h, "Loading park…")),
          onFailure: () =>
            page.children(
              PageHead(h, { title: "Park unavailable" }),
              Feedback(h, "We couldn’t load the park. Please refresh the page."),
            ),
          onSuccess: (location) => {
            const { events } = toPreview(location);

            return page.children(
              LocationHeader(h, { props: { location, session } }),
              Schedule(h, {
                events,
                signedIn: Option.isSome(session),
                query,
                onQuery: (query) => Message.QueryChanged({ query }),
                onClear: Message.QueryCleared(),
              }),
            );
          },
        }),
      );
  },
}).pipe(Component.provide(LocationByIdQuery.layer, { server: false }));
