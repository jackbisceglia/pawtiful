import type { VisitWithEvent } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, DateTime } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import { dayOf, minuteOfDay } from "../../lib/visits/day.js";
import type { UpcomingVisitsResult } from "../../lib/visits/upcoming.query.js";
import { Routes } from "../../routes/index.js";
import { Feedback } from "../../ui/Feedback.js";
import { GuestAvatar } from "../../ui/GuestAvatar.js";
import { Row } from "../../ui/Row.js";
import { Skeleton } from "../../ui/Skeleton.js";
import { timeLabel } from "../../ui/Slot.js";
import runningDog from "./running-dog.png";

const names = new Intl.ListFormat("en-US");

const VisitRow = <M>(h: Html.H<M>, { id, guests, otherGuests, event: { location, startsAt } }: VisitWithEvent) => {
  const { timezone } = location;
  const day = dayOf(startsAt, timezone);
  const going = `${names.format(Array.map(guests, (guest) => guest.name))} ${guests.length === 1 ? "is" : "are"} going`;
  return h.li.key(id).children(
    Row(h, {
      href: Routes.Location.href({ params: { id: location.id }, search: { day } }),
      tile: GuestAvatar(h, guests[0]),
      title: location.title,
      meta: DateTime.formatUtc(DateTime.makeUnsafe(day), { locale: "en-US", weekday: "long", month: "short", day: "numeric" }),
      trailing: timeLabel(minuteOfDay(startsAt, timezone)),
      description: otherGuests.length === 0 ? going : `${going} with ${names.format(Array.map(otherGuests, (guest) => guest.name))}`,
    }),
  );
};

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

export const UpcomingVisits = <M>(h: Html.H<M>, result: UpcomingVisitsResult) =>
  h.section
    .class("section")
    .attr("aria-labelledby", "home-upcoming")
    .children(
      h.h2.class("section__title").attr("id", "home-upcoming").children("Upcoming"),
      AsyncResult.match(result, {
        onInitial: () => Skeleton(h, "Loading upcoming visits…"),
        onFailure: () => Feedback(h, "We couldn’t load your visits. Please refresh the page."),
        onSuccess: ({ value }) => value.length === 0 ? NoVisits(h) : h.ul.class("list").children(Array.map(value, (visit) => VisitRow(h, visit))),
      }),
    );
