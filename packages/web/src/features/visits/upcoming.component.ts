import type { VisitWithEvent } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, Boolean, DateTime, Match, Number, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import type { ActiveGuestsResult } from "../../lib/guests/active.query.js";
import { dayOf, minuteOfDay } from "../../lib/visits/day.js";
import type { UpcomingVisitsResult } from "../../lib/visits/upcoming.query.js";
import { Routes } from "../../routes/index.js";
import { Avatar } from "../../ui/Avatar.js";
import { Feedback } from "../../ui/Feedback.js";
import { GuestAvatar } from "../../ui/GuestAvatar.js";
import { Icon } from "../../ui/Icon.js";
import { Row } from "../../ui/Row.js";
import { Skeleton } from "../../ui/Skeleton.js";
import { countLabel, timeLabel } from "../../ui/Slot.js";
import runningDog from "./running-dog.png";

const listFormat = new Intl.ListFormat("en-US");

const guestLabel = (names: readonly string[], total: number) =>
  Match.value(Array.length(names)).pipe(
    Match.when(0, () => countLabel(total)),
    Match.when(total, () => listFormat.format(names)),
    Match.orElse((known) => {
      const missing = Number.subtract(total, known);
      return listFormat.format(Array.append(names, `${String(missing)} more`));
    }),
  );

const visitGuests = (guestIds: VisitWithEvent["guestIds"], active: ActiveGuestsResult) => {
  const activeGuests = Option.getOrElse(AsyncResult.value(active), () => []);
  const guests = Array.filter(activeGuests, ({ id }) => Array.contains(guestIds, id));
  const total = Array.length(guestIds);
  const label = guestLabel(Array.map(guests, ({ name }) => name), total);

  return {
    first: Array.head(guests),
    additional: Number.decrement(total),
    label,
    description: Boolean.match(total === 1, {
      onTrue: () => `${label} is going`,
      onFalse: () => `${label} are going`,
    }),
  };
};

const GuestsTile = <M>(h: Html.H<M>, { first, additional, label }: ReturnType<typeof visitGuests>) =>
  h.span.class("upcoming__guests").attr("title", label).children(
    Option.match(first, {
      onNone: () => Avatar(h, { child: Icon(h, "paw") }),
      onSome: (guest) => GuestAvatar(h, guest),
    }),
    Boolean.match(additional > 0, {
      onTrue: () => h.span.class("upcoming__more").children(`+${String(additional)}`),
      onFalse: () => undefined,
    }),
  );

const VisitRow = <M>(h: Html.H<M>, { id, guestIds, event: { location, startsAt } }: VisitWithEvent, active: ActiveGuestsResult) => {
  const { timezone } = location;
  const day = dayOf(startsAt, timezone);

  const guests = visitGuests(guestIds, active);

  return h.li.key(id).children(
    Row(h, {
      href: Routes.Location.href({ params: { id: location.id }, search: { day } }),
      tile: GuestsTile(h, guests),
      title: location.title,
      meta: DateTime.formatUtc(DateTime.makeUnsafe(day), { locale: "en-US", weekday: "long", month: "short", day: "numeric" }),
      trailing: timeLabel(minuteOfDay(startsAt, timezone)),
      description: guests.description,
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
