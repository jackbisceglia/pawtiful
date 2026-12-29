import { Array, Option, Schema, String } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { SavedLocationList } from "../../../features/locations/saved-list.component.js";
import { SavedLocationUpdates } from "../../../features/locations/saved-updates.component.js";
import { UpcomingVisits } from "../../../features/visits/upcoming.component.js";
import { User } from "../../../lib/auth/schema.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";
import { Locations } from "../../../lib/locations/preview.js";
import { savedLocations, SavedLocationsQuery } from "../../../lib/locations/saved.query.js";
import { Loading } from "../../../ui/Loading.js";

const date = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "long",
  month: "long",
  day: "numeric",
});

const yours = Array.take(Locations, 2);

export const DashboardPage = Html.component({
  name: "DashboardPage",
  props: Schema.Struct({ session: Schema.Option(User) }),
  reads: { viewer: SavedLocationUpdates },
  queries: { saved: savedLocations },
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  head: () => [Head.title("Dashboard")],
  update: ($) => $.model,
  view: (h) =>
    h.main.class("page dashboard").children(
      Option.match(h.props.session, {
        onNone: () => null,
        onSome: ({ name }) =>
          AsyncResult.builder(h.queries.saved)
            .onInitial(() => Loading(h, "Loading dashboard…"))
            .orElse(() => [
              PageHead(h, { title: `Hey, ${String.capitalize(name)}`, meta: date.format() }),
              UpcomingVisits(h, yours),
              SavedLocationList(h, h.queries.saved, h.reads.viewer.pending),
            ]),
      }),
    ),
}).pipe(Component.provide(SavedLocationsQuery.layer));
