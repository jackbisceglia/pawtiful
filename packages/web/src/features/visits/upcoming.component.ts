import type { VisitWithEvent } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, DateTime, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import type { ActiveGuestsResult } from "../../lib/guests/active.query.js";
import { dayOf, minuteOfDay } from "../../lib/visits/day.js";
import type { UpcomingVisitsResult } from "../../lib/visits/upcoming.query.js";
import { Routes } from "../../routes/index.js";
import { Avatar } from "../../ui/Avatar.js";
import { Feedback } from "../../ui/Feedback.js";
import { AvatarTiles, GuestAvatar } from "../../ui/GuestAvatar.js";
import { Icon } from "../../ui/Icon.js";
import { Row } from "../../ui/Row.js";
import { Skeleton } from "../../ui/Skeleton.js";
import { timeLabel } from "../../ui/Slot.js";
import runningDog from "./running-dog.png";

const names = new Intl.ListFormat("en-US");

const VisitRow = <M>(h: Html.H<M>, { id, guestIds, event: { location, startsAt } }: VisitWithEvent, active: ActiveGuestsResult) => {
  const { timezone } = location;
  const day = dayOf(startsAt, timezone);

  const guests = Array.filter(Option.getOrElse(AsyncResult.value(active), () => []), (guest) => Array.contains(guestIds, guest.id));
  const date = DateTime.formatUtc(DateTime.makeUnsafe(day), { locale: "en-US", weekday: "long", month: "short", day: "numeric" });
  const going = guests.length === guestIds.length
    ? `${names.format(Array.map(guests, (guest) => guest.name))} ${guests.length === 1 ? "is" : "are"} going`
    : `${String(guestIds.length)} dogs are going`;

  return h.li.key(id).children(
    Row(h, {
      href: Routes.Location.href({ params: { id: location.id }, search: { day } }),
      tile: Array.match(guests, {
        onEmpty: () => Avatar(h, { child: Icon(h, "paw") }),
        onNonEmpty: (attending) => attending.length === 1
          ? GuestAvatar(h, attending[0])
          : h.span.class("upcoming-guests").children(...AvatarTiles(h, { guests: attending, size: "sm", max: 3 })),
      }),
      title: location.title,
      meta: guestIds.length > 1
        ? h.span.class("upcoming-detail").children(h.span.children(date), " · ", h.span.children(going))
        : date,
      trailing: timeLabel(minuteOfDay(startsAt, timezone)),
      description: guests.length === 1 && guestIds.length === 1 ? going : undefined,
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

export const UpcomingVisits = <M>(h: Html.H<M>, result: UpcomingVisitsResult, active: ActiveGuestsResult) =>
  h.section
    .class("section")
    .attr("aria-labelledby", "home-upcoming")
    .children(
      h.h2.class("section__title").attr("id", "home-upcoming").children("Upcoming"),
      AsyncResult.match(result, {
        onInitial: () => Skeleton(h, "Loading upcoming visits…"),
        onFailure: () => Feedback(h, "We couldn’t load your visits. Please refresh the page."),
        onSuccess: ({ value }) =>
          Array.match(value, {
            onEmpty: () => NoVisits(h),
            onNonEmpty: (visits) => h.ul.class("list").children(Array.map(visits, (visit) => VisitRow(h, visit, active))),
          }),
      }),
    );
