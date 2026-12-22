import { Array, String as Str } from "effect";
import type { Html } from "effect/ui/html";

import { GuestAvatar, type RowGuest } from "../../components/GuestAvatar.js";
import { LocationTile } from "../../components/LocationTile.js";
import { Routes } from "../../routes/index.js";
import { buttonClass } from "../../ui/Button.js";
import { type EventPreview, type LocationPreview, Locations } from "./locations.js";
import { Row } from "./Page.js";

const YourLocations = Array.take(Locations, 2);

const attendance = (yours: RowGuest, others: readonly RowGuest[]) =>
  Array.match(others, {
    onEmpty: () => `${yours.name} is going`,
    onNonEmpty: (others) =>
      `${yours.name} is going with ${Array.join(Array.map(others, (guest) => guest.name), ", ")}`,
  });

const VisitRow = <M>(h: Html.H<M>, location: LocationPreview, { time, otherGuests }: EventPreview, yours: RowGuest) =>
  h.li.key(`${location.id} ${time}`).children(
    Row(h, {
      href: Routes.Location.href({ params: { id: location.id } }),
      tile: GuestAvatar(h, yours),
      title: location.name,
      meta: location.day,
      trailing: time,
      description: attendance(yours, otherGuests),
    }),
  );

const LocationCard = <M>(h: Html.H<M>, location: LocationPreview) =>
  h.li.key(location.id).children(
    Row(h, {
      href: Routes.Location.href({ params: { id: location.id } }),
      tile: LocationTile(h, location.art),
      title: location.name,
      meta: Str.split(location.address, ",")[0],
    }),
  );

const NoVisits = <M>(h: Html.H<M>) =>
  h.div.class("card parks__empty").children(
    h.p.class("p muted").children("You have no visits planned."),
    h.a.class(buttonClass({ size: "sm" })).attr("href", Routes.Locations.href()).children("Find a park"),
  );

export const HomeSections = <M>(h: Html.H<M>) => {
  const visits = Array.flatMap(YourLocations, (location) =>
    Array.flatMap(location.events, (event) =>
      event.yourGuest === undefined ? [] : [VisitRow(h, location, event, event.yourGuest)],
    ),
  );

  return [
    h.section
      .class("section")
      .attr("aria-labelledby", "home-upcoming")
      .children(
        h.h2.class("section__title").attr("id", "home-upcoming").children("Upcoming"),
        visits.length === 0 ? NoVisits(h) : h.ul.class("account-list").children(visits),
      ),
    YourLocations.length > 0 &&
      h.section
        .class("section")
        .attr("aria-labelledby", "home-parks")
        .children(
          h.h2.class("section__title").attr("id", "home-parks").children("Your Parks"),
          h.ul
            .class("account-list account-list--pair")
            .children(Array.map(YourLocations, (location) => LocationCard(h, location))),
        ),
  ];
};
