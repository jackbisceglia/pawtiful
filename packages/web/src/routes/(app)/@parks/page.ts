import { Schema } from "effect";
import { Component, Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { LocationList } from "../../../features/locations/list.component.js";
import { User } from "../../../lib/auth/schema.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";
import { locationList, LocationListQuery } from "../../../lib/locations/list.query.js";
import { savedLocations } from "../../../lib/locations/saved.query.js";
import { Feedback } from "../../../ui/Feedback.js";
import { Loading } from "../../../ui/Loading.js";
import { MatchQueryState } from "../../../ui/MatchQueryState.js";

export const LocationsPage = Html.component({
  name: "LocationsPage",
  queries: { locations: locationList, saved: savedLocations },
  props: Schema.Struct({ session: Schema.Option(User) }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  head: () => [Head.title("Parks")],
  update: ($) => $.model,
  view: (h) =>
    h.main.class("page").children(
      PageHead(h, { title: "Parks" }),
      MatchQueryState(h.queries.locations, {
        onInitial: () => Loading(h, "Loading parks…"),
        onFailure: () => Feedback(h, "We couldn’t load the parks. Please refresh the page."),
        onSuccess: (directory) => LocationList(h, { props: { directory, session: h.props.session } }),
      }),
    ),
}).pipe(Component.provide(LocationListQuery.layer, { server: false }));
