import { Array } from "effect";
import type { Html } from "effect/ui/html";

import type { EventPreview, LocationPreview } from "../../lib/locations/preview.js";
import { Routes } from "../../routes/index.js";
import { GuestAvatar, type RowGuest } from "../../ui/GuestAvatar.js";
import { Row } from "../../ui/Row.js";
import runningDog from "./running-dog.png";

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

const NoVisits = <M>(h: Html.H<M>) =>
  h.div.class("card empty no-visits").children(
    h.div.class("no-visits__scene").children(
      h.div.class("no-visits__track").attr("aria-hidden", "true").children(
        h.div.class("no-visits__dog").children(h.img.class("no-visits__stride").attrs({ src: runningDog, alt: "" })),
      ),
      h.div.class("no-visits__text row__body").children(
        h.p.class("row__title").children("No visits coming up"),
        h.p.class("no-visits__detail row__meta").children("When you plan one, you’ll find its park, day and time here."),
      ),
    ),
  );

export const UpcomingVisits = <M>(h: Html.H<M>, locations: readonly LocationPreview[]) => {
  const visits = Array.flatMap(locations, (location) =>
    Array.flatMap(location.events, (event) =>
      event.yourGuest === undefined ? [] : [VisitRow(h, location, event, event.yourGuest)],
    ),
  );

  return h.section
    .class("section")
    .attr("aria-labelledby", "home-upcoming")
    .children(
      h.h2.class("section__title").attr("id", "home-upcoming").children("Upcoming"),
      visits.length === 0 ? NoVisits(h) : h.ul.class("list").children(visits),
    );
};
