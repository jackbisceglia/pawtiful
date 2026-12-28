import { Array, String as Str } from "effect";
import type { Html } from "effect/ui/html";

import type { LocationPreview } from "../../lib/locations/preview.js";
import { Routes } from "../../routes/index.js";
import { Icon } from "../../ui/Icon.js";
import { Row } from "../../ui/Row.js";
import { matches, NoResults, type Search, SearchField } from "../../ui/Search.js";
import { LocationTile } from "./tile.component.js";
import { Wash } from "./wash.component.js";

const LocationCard = <M>(h: Html.H<M>, { id, name, address }: LocationPreview) =>
  h.li.key(id).children(
    h.a
      .class("card card--interactive row parks__location")
      .attr("href", Routes.Location.href({ params: { id } }))
      .children(
        Wash(h),
        h.div.class("row__body").children(
          h.h2.class("parks__name").children(name),
          h.p.class("parks__address").children(address),
        ),
        Icon(h, "chevronRight"),
      ),
  );

const LocationRow = <M>(h: Html.H<M>, { id, art, name }: LocationPreview, meta: string) =>
  h.li.key(id).children(
    Row(h, {
      href: Routes.Location.href({ params: { id } }),
      tile: LocationTile(h, art),
      title: name,
      meta,
    }),
  );

type LocationListOptions<M> = Search<M> & { readonly locations: readonly LocationPreview[] };

export const LocationList = <M>(h: Html.H<M>, { locations, query, onQuery, onClear }: LocationListOptions<M>) => {
  if (locations.length === 0) {
    return h.div.class("card empty").children(h.p.class("p muted").children("There are no parks yet."));
  }

  const words = Str.split(query, /[\s,]+/);
  const shown = Array.filter(locations, ({ name, address }) =>
    Array.every(words, (word) => matches(word, [name, address])),
  );

  return [
    h.div.class("parks__bar").children(
      h.div.class("parks__search").children(
        Icon(h, "search"),
        SearchField(h, {
          id: "parks-search",
          label: "Search parks",
          placeholder: "Search by name or address",
          query,
          onQuery,
        }),
      ),
      // NoResults announces an empty search itself.
      h.p
        .class("parks__count")
        .attr("role", "status")
        .children(shown.length > 0 && `${String(shown.length)} ${shown.length === 1 ? "park" : "parks"}`),
    ),
    shown.length === 0
      ? NoResults(h, { things: "parks", query, onClear })
      : h.ul
          .class("list")
          .children(Array.map(shown, (location) => LocationCard(h, location))),
  ];
};

export const YourLocations = <M>(h: Html.H<M>, locations: readonly LocationPreview[]) =>
  locations.length > 0 &&
  h.section
    .class("section")
    .attr("aria-labelledby", "home-parks")
    .children(
      h.h2.class("section__title").attr("id", "home-parks").children("Your Parks"),
      h.ul
        .class("list list--pair")
        .children(
          Array.map(locations, (location) => LocationRow(h, location, Str.split(location.address, ",")[0])),
        ),
    );
