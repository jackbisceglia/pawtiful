import type { LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Match, Schema, String as Str } from "effect";
import { AsyncResult } from "effect/reactivity";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { LocationListQuery } from "../../lib/locations/list.query.js";
import { toPreview } from "../../lib/locations/preview.js";
import { savedStatus } from "../../lib/locations/saved-status.js";
import { Feedback } from "../../ui/Feedback.js";
import { Icon } from "../../ui/Icon.js";
import { Loading } from "../../ui/Loading.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";
import { focusSearch, matches, NoResults, SearchField } from "../../ui/Search.js";
import { LocationCard } from "./card.component.js";
import { SavedLocationUpdates } from "./saved-updates.component.js";

const Message = UiSchema.TaggedEnum({
  QueryChanged: { query: Schema.String },
  QueryCleared: {},
});

const filterLocations = (locations: readonly LocationWithViewer[], query: string) => {
  const words = Str.split(query, /[\s,]+/);

  return Array.filter(locations, (location) => {
    const { name, address } = toPreview(location);
    return Array.every(words, (word) => matches(word, [name, address]));
  });
};

const countLabel = Match.type<number>().pipe(
  Match.when(1, () => "1 park"),
  Match.orElse((count) => `${String(count)} parks`),
);

const Empty = (h: Html.H<typeof Message.Type>, locations: readonly LocationWithViewer[], query: string) =>
  Array.match(locations, {
    onEmpty: () => h.div.class("card empty").children(h.p.class("p muted").children("There are no parks yet.")),
    onNonEmpty: () => NoResults(h, { things: "parks", query, onClear: Message.QueryCleared() }),
  });

export const LocationList = Html.component({
  name: "LocationList",
  props: Schema.Struct({ locations: AsyncResult.Schema(LocationListQuery) }),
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
    const search = h.div.class("parks__search").children(
      Icon(h, "search"),
      SearchField(h, {
        id: "parks-search",
        label: "Search parks",
        placeholder: "Search by name or address",
        query,
        onQuery: (query) => Message.QueryChanged({ query }),
      }),
    );

    const { count, content } = MatchQueryState(h.props.locations, {
      onInitial: () => ({ count: null, content: Loading(h, "Loading parks…") }),
      onFailure: () => ({
        count: null,
        content: Feedback(h, "We couldn’t load the parks. Please refresh the page."),
      }),
      onSuccess: (locations) =>
        Array.match(filterLocations(locations, query), {
          onEmpty: () => ({ count: null, content: Empty(h, locations, query) }),
          onNonEmpty: (shown) => ({
            count: countLabel(shown.length),
            content: h.ul.class("list").children(
              Array.map(shown, (location) => LocationCard(h, location, "h2", savedStatus(location, h.reads.viewer))),
            ),
          }),
        }),
    });

    return h.div.class("section").children(
      h.div.class("parks__bar").children(
        search,
        h.p.class("parks__count").attr("role", "status").children(count),
      ),
      content,
    );
  },
});
