import type { Guest } from "@pawtiful/core/modules/guests/contract/schema";
import type { VisitWithEvent } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, type DateTime, Layer, Option, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { User } from "../../lib/auth/schema.js";
import { ActiveGuestsQuery, activeGuests } from "../../lib/guests/active.query.js";
import { currentMinute } from "../../lib/visits/clock.js";
import { addDays, dayLabel, dayOf, isPast, minuteOfDay } from "../../lib/visits/day.js";
import { UpcomingVisitsQuery, upcomingVisits } from "../../lib/visits/upcoming.query.js";
import { Routes } from "../../routes/index.js";
import { buttonClass } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { GuestAvatar } from "../../ui/GuestAvatar.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";
import { LoadingRow, Row } from "../../ui/Row.js";
import { SkeletonList } from "../../ui/Skeleton.js";
import { timeLabel } from "../../ui/Slot.js";

const Message = UiSchema.TaggedEnum({ MinuteChanged: { now: Schema.DateTimeUtc } });

const names = new Intl.ListFormat("en-US");

type VisitRowProps = {
  readonly visit: VisitWithEvent;
  readonly guests: readonly Guest[];
  readonly now: DateTime.Utc;
};

const VisitRow = <M>(h: Html.H<M>, { visit: { id, guestIds, event }, guests, now }: VisitRowProps) => {
  const { location, startsAt } = event;
  const day = dayOf(startsAt, location.timezone);
  const today = dayOf(now, location.timezone);
  const { label, date } = dayLabel(day, today);
  const going = Array.filter(guests, (guest) => Array.contains(guestIds, guest.id));

  return h.li.key(id).children(
    Row(h, {
      href: Routes.Location.href({ params: { id: location.id }, search: { day: day === today ? undefined : day } }),
      tile: Option.match(Array.head(going), {
        onNone: () => GuestAvatar(h, { name: location.title }),
        onSome: ({ name, photo }) => GuestAvatar(h, { name, photo }),
      }),
      title: location.title,
      meta: day <= addDays(today, 1) ? label : `${label}, ${date}`,
      trailing: timeLabel(minuteOfDay(startsAt, location.timezone)),
      description: going.length === 0 ? undefined : `with ${names.format(Array.map(going, ({ name }) => name))}`,
    }),
  );
};

const NoVisits = <M>(h: Html.H<M>) =>
  h.div.class("card empty").children(
    h.p.class("p muted").children("You have no visits planned."),
    h.a.class(buttonClass({ size: "sm" })).attr("href", Routes.Locations.href()).children("Find a park"),
  );

const LoadingVisits = <M>(h: Html.H<M>) =>
  SkeletonList(h, { label: "Loading your visits…", row: () => LoadingRow(h) });

/** The signed-in User's Visits that haven't passed, soonest first. */
export const UpcomingVisits = Html.component({
  name: "UpcomingVisits",
  props: Schema.Struct({ session: Schema.Option(User) }),
  queries: { visits: upcomingVisits, guests: activeGuests },
  model: Schema.Struct({ now: Schema.Option(Schema.DateTimeUtc) }),
  message: Message,
  restore: false,
}).make({
  init: () => ({ now: Option.none() }),
  subscriptions: () => [
    Subscription.make("clock", currentMinute.pipe(Stream.map((now) => Message.MinuteChanged({ now })))),
  ],
  update: { MinuteChanged: (_, { now }) => ({ now: Option.some(now) }) },
  view: (h, { now }) => {
    const guests = Option.getOrElse(AsyncResult.value(h.queries.guests), () => []);

    return h.section.class("section").attr("aria-labelledby", "home-upcoming").children(
      h.h2.class("section__title").attr("id", "home-upcoming").children("Upcoming"),
      MatchQueryState(h.queries.visits, {
        onInitial: () => LoadingVisits(h),
        onFailure: () => Feedback(h, "We couldn’t load your visits. Please refresh the page."),
        onSuccess: (visits) =>
          Option.match(now, {
            onNone: () => LoadingVisits(h),
            onSome: (now) => {
              const upcoming = Array.filter(visits, ({ event }) => !isPast(event.startsAt, now));

              return upcoming.length === 0
                ? NoVisits(h)
                : h.ul.class("list").children(Array.map(upcoming, (visit) => VisitRow(h, { visit, guests, now })));
            },
          }),
      }),
    );
  },
}).pipe(Component.provide(Layer.merge(UpcomingVisitsQuery.layer, ActiveGuestsQuery.layer)));
