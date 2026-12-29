import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Option, Schema, String as Str } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { User } from "../../lib/auth/schema.js";
import { addressOf } from "../../lib/locations/address.js";
import { lastSavedLocations, savedLocations, SavedLocationsQuery } from "../../lib/locations/saved.query.js";
import { Routes } from "../../routes/index.js";
import { buttonClass } from "../../ui/Button.js";
import { Icon } from "../../ui/Icon.js";
import { focusSearch, matches, NoResults, SearchField } from "../../ui/Search.js";
import { SkeletonList, SkeletonText } from "../../ui/Skeleton.js";
import { SavedLocationsError } from "./saved-error.component.js";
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

const LoadingCard = <M>(h: Html.H<M>) =>
  h.div.class("card row parks__location").children(
    h.div.class("row__body").children(
      h.div.class("parks__name").children(SkeletonText(h, "8em")),
      h.div.class("parks__address").children(SkeletonText(h, "7em")),
    ),
  );

export const LoadingDirectory = <M>(h: Html.H<M>) =>
  h.div.class("section").children(
    h.div.class("parks__bar skeleton-in").children(
      h.div.class("parks__search").children(h.span.class("input skeleton")),
    ),
    SkeletonList(h, { label: "Loading parks…", row: () => LoadingCard(h) }),
  );

const List = Html.component({
  name: "LocationList",
  props: Schema.Struct({
    session: Schema.Option(User),
    directory: Schema.optionalKey(Schema.Array(Location)),
  }),
  queries: { saved: savedLocations },
  model: Schema.Struct({ query: Schema.String }),
  message: Message,
});

const LocationCard = List.fragment((h, { id, title, city, region }: Location) => {
  const showMarker = h.props.directory !== undefined && Option.isSome(h.props.session);
  const isSaved = Option.exists(lastSavedLocations(h.queries.saved), Array.some((item) => item.id === id));

  return h.li.key(id).children(
    h.a
      .class("card card--interactive row parks__location")
      .attr("href", Routes.Location.href({ params: { id } }))
      .children(
        Wash(h, "hover"),
        Wash(h, "press"),
        h.div.class("row__body").children(
          (h.props.directory === undefined ? h.h3 : h.h2).class("parks__name").children(
            title,
            showMarker && h.span.class("parks__marker").children(
              isSaved && Icon(h, "star"),
              isSaved && h.span.class("sr-only").children("In My Parks"),
            ),
          ),
          h.p.class("parks__address").children(`${city}, ${region}`),
        ),
        Icon(h, "chevronRight"),
      ),
  );
});

export const LocationList = List.make({
  init: () => ({ query: "" }),
  update: {
    QueryChanged: ($, { query }) => $.evolve({ query }),
    QueryCleared: ($) => $.evolve({ query: "" }).run(focusSearch),
  },
  view: (h, { query }) => {
    const { directory } = h.props;
    const { saved } = h.queries;
    const Cards = (locations: readonly Location[]) =>
      h.ul.class("list").children(Array.map(locations, (location) => LocationCard(h, location)));

    if (directory === undefined) {
      return h.section.class("section").attr("aria-labelledby", "home-parks").children(
        h.h2.class("section__title").attr("id", "home-parks").children("My Parks"),
        Option.match(lastSavedLocations(saved), {
          onNone: () => null,
          onSome: (locations) => (locations.length === 0 ? Empty(h) : Cards(locations)),
        }),
        AsyncResult.builder(saved)
          .onError((error, { waiting }) => SavedLocationsError(h, { props: { error, waiting } }))
          .onSuccess(() => null)
          .orElse(() => SkeletonList(h, { label: "Loading My Parks…", row: () => LoadingCard(h) })),
      );
    }

    if (directory.length === 0) {
      return h.div.class("card empty").children(h.p.class("p muted").children("There are no parks yet."));
    }

    const words = Str.split(query, /[\s,]+/);
    const shown = Array.filter(directory, (location) =>
      Array.every(words, (word) => matches(word, [location.title, addressOf(location)])),
    );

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
}).pipe(Component.provide(SavedLocationsQuery.layer));
