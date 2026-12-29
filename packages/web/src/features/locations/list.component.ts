import { type Location, LocationSummary } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Option, Schema, String as Str } from "effect";
import { AsyncResult } from "effect/reactivity";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { User } from "../../lib/auth/schema.js";
import { toPreview } from "../../lib/locations/preview.js";
import { lastSavedLocations, savedLocations } from "../../lib/locations/saved.query.js";
import { Routes } from "../../routes/index.js";
import { buttonClass } from "../../ui/Button.js";
import { Icon } from "../../ui/Icon.js";
import { Loading } from "../../ui/Loading.js";
import { focusSearch, matches, NoResults, SearchField } from "../../ui/Search.js";
import { SavedLocationsError } from "./saved-error.component.js";
import { pendingSavedLocations, SavedLocationUpdates, savedStatus } from "./saved-updates.component.js";
import { Wash } from "./wash.component.js";

const Message = UiSchema.TaggedEnum({
  QueryChanged: { query: Schema.String },
  QueryCleared: {},
});

const Empty = <M>(h: Html.H<M>) =>
  h.div.class("card empty").children(
    h.p.class("p muted").children("Open a park and select the star beside its name to save it here."),
    h.a.class(buttonClass({ size: "sm" })).attr("href", Routes.Locations.href()).children("Find a park"),
  );

const LocationCard = <M>(
  h: Html.H<M>,
  { id, title, city, region }: Location,
  heading: "h2" | "h3",
  saved: Option.Option<boolean> = Option.none(),
) => {
  return h.li.key(id).children(
    h.a
      .class("card card--interactive row parks__location")
      .attr("href", Routes.Location.href({ params: { id } }))
      .children(
        Wash(h, "hover"),
        Wash(h, "press"),
        h.div.class("row__body").children(
          h[heading].class("parks__name").children(
            title,
            Option.isSome(saved) && h.span.class("parks__marker").children(
              saved.value && Icon(h, "star"),
              saved.value && h.span.class("sr-only").children("In My Parks"),
            ),
          ),
          h.p.class("parks__address").children(`${city}, ${region}`),
        ),
        Icon(h, "chevronRight"),
      ),
  );
};

export const SavedLocationList = Html.component({
  name: "SavedLocationList",
  props: Schema.Struct({ session: Schema.Option(User) }),
  reads: { viewer: SavedLocationUpdates },
  queries: { saved: savedLocations },
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const { saved } = h.queries;

    return h.section.class("section").attr("aria-labelledby", "home-parks").children(
      h.h2.class("section__title").attr("id", "home-parks").children("My Parks"),
      Option.match(lastSavedLocations(saved), {
        onNone: () => null,
        onSome: (locations) => {
          const items = pendingSavedLocations(locations, h.reads.viewer.pending);
          return items.length === 0
            ? Empty(h)
            : h.ul.class("list").children(Array.map(items, (item) => LocationCard(h, item, "h3")));
        },
      }),
      AsyncResult.builder(saved)
        .onError((error, { waiting }) => SavedLocationsError(h, { props: { error, waiting } }))
        .onSuccess(() => null)
        .orElse(() => Loading(h, "Loading My Parks…")),
    );
  },
});

export const LocationList = Html.component({
  name: "LocationList",
  props: Schema.Struct({ directory: Schema.Array(LocationSummary) }),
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
    const Cards = (locations: readonly LocationSummary[]) =>
      h.ul.class("list").children(Array.map(locations, (item) => LocationCard(h, item, "h2", savedStatus(item, h.reads.viewer))));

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
      shown.length === 0 ? NoResults(h, { things: "parks", query, onClear: Message.QueryCleared() }) : Cards(shown),
    );
  },
});
