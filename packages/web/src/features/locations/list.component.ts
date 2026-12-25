import { Array, String as Str } from "effect";
import type { Html } from "effect/ui/html";

import type { LocationPreview } from "../../lib/locations/preview.js";
import { LocationTile } from "../../lib/locations/tile.component.js";
import { Routes } from "../../routes/index.js";
import { Row } from "../../ui/Row.js";
import { matches, NoResults, type Search, SearchField } from "../../ui/Search.js";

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

export const LocationList = <M>(h: Html.H<M>, { locations, query, onQuery }: LocationListOptions<M>) => {
  if (locations.length === 0) {
    return h.div.class("card empty").children(h.p.class("p muted").children("There are no parks yet."));
  }

  const shown = Array.filter(locations, ({ name, address }) => matches(query, [name, address]));

  return [
    SearchField(h, {
      id: "parks-search",
      label: "Search parks",
      placeholder: "Search by name or address",
      query,
      onQuery,
    }),
    shown.length === 0
      ? NoResults(h, { things: "parks", query, onQuery })
      : h.ul
          .class("list list--grid")
          .children(Array.map(shown, (location) => LocationRow(h, location, location.address))),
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
