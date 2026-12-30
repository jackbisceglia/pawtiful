import { Layer, Option, Schema, String } from "effect";
import { Component, Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { SavedLocationList } from "../../../features/locations/saved-list.component.js";
import { UpcomingVisits } from "../../../features/visits/upcoming.component.js";
import { User } from "../../../lib/auth/schema.js";
import { activeGuests, ActiveGuestsQuery } from "../../../lib/guests/active.query.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";
import { savedLocations, SavedLocationsQuery } from "../../../lib/locations/saved.query.js";
import { upcomingVisits, UpcomingVisitsQuery } from "../../../lib/visits/upcoming.query.js";

const date = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "long",
  month: "long",
  day: "numeric",
});

export const DashboardPage = Html.component({
  name: "DashboardPage",
  props: Schema.Struct({ session: Schema.Option(User) }),
  queries: { saved: savedLocations, upcoming: upcomingVisits, guests: activeGuests },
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
        onSome: ({ name }) => [
          PageHead(h, { title: `Hey, ${String.capitalize(name)}`, meta: date.format() }),
          UpcomingVisits(h, h.queries.upcoming, h.queries.guests),
          SavedLocationList(h, h.queries.saved),
        ],
      }),
    ),
}).pipe(Component.provide(Layer.mergeAll(SavedLocationsQuery.layer, UpcomingVisitsQuery.layer, ActiveGuestsQuery.layer)));
