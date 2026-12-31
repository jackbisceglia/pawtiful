import { Day } from "@pawtiful/core/lib/schema";
import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { DateTime, Layer, Option, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Router, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { GuestForm } from "../../../../features/guests/form.component.js";
import { LocationDetails } from "../../../../features/locations/details.component.js";
import { LocationHeader } from "../../../../features/locations/header.component.js";
import { DayBar } from "../../../../features/visits/day-bar.component.js";
import { Schedule } from "../../../../features/visits/schedule.component.js";
import { VisitSheet } from "../../../../features/visits/visit-sheet.component.js";
import { User } from "../../../../lib/auth/schema.js";
import { PageHead, PendingPageHead } from "../../../../lib/layout/page-head.component.js";
import { LocationByIdQuery } from "../../../../lib/locations/by-id.query.js";
import { catalogTimezone } from "../../../../lib/locations/timezone.js";
import { currentMinute } from "../../../../lib/visits/clock.js";
import { addDays, dayLabel, dayOf } from "../../../../lib/visits/day.js";
import { ScheduleQuery } from "../../../../lib/visits/schedule.query.js";
import { Feedback } from "../../../../ui/Feedback.js";
import { MatchQueryState } from "../../../../ui/MatchQueryState.js";
import { Routes } from "../../../index.js";
import { NotFound } from "./not-found.component.js";

const DETAILS_ID = "park-details";

const Message = UiSchema.TaggedEnum({
  MinuteChanged: { now: Schema.DateTimeUtc },
  DayChanged: { day: Schema.UndefinedOr(Day) },
  SlotChosen: { startsAt: Schema.DateTimeUtc },
  VisitClosed: {},
  DetailsRequested: {},
  DetailsClosed: {},
});

const scheduleArgs = (id: LocationId, day?: Day) => ({
  params: { locationId: id },
  query: day === undefined ? {} : { day },
});

const RefreshToday = Command.make("visits/RefreshToday", { args: { id: LocationId } }, ({ id }) =>
  ScheduleQuery.invalidate(scheduleArgs(id)),
);

export const LocationPage = Html.component({
  name: "LocationPage",
  props: Schema.Struct({
    id: LocationId,
    day: Schema.UndefinedOr(Day),
    session: Schema.Option(User),
  }),
  queries: {
    location: { query: LocationByIdQuery, restore: false, args: ({ props: { id } }) => ({ params: { locationId: id } }) },
    schedule: {
      query: ScheduleQuery,
      dropPrevious: true,
      restore: false,
      args: ({ props: { id, day } }) => scheduleArgs(id, day),
    },
  },
  model: Schema.Struct({
    now: Schema.DateTimeUtc,
    // The time outlasts the open sheet, so its words don't disappear while it closes.
    visit: Schema.Struct({ startsAt: Schema.Option(Schema.DateTimeUtc), open: Schema.Boolean }),
    details: Schema.Boolean,
  }),
  message: Message,
  restore: false,
  children: ($) => ({
    // Bound here, so closing the sheet doesn't cancel a dog that is still saving.
    guestForm: Option.match($.props.session, {
      onNone: () => null,
      onSome: ({ id }) => Component.child(GuestForm, { key: id }),
    }),
  }),
}).make({
  init: () => ({ now: DateTime.startOf(DateTime.nowUnsafe(), "minute"), visit: { startsAt: Option.none(), open: false }, details: false }),
  head: ({ queries }) => [
    Head.title(
      Option.match(AsyncResult.value(queries.location), { onNone: () => "Park", onSome: ({ title }) => title }),
    ),
  ],
  subscriptions: () => [
    Subscription.make("clock", currentMinute.pipe(Stream.map((now) => Message.MinuteChanged({ now })))),
  ],
  update: {
    MinuteChanged: ($, { now }) => {
      const next = $.evolve({ now: () => now });
      const { location, schedule } = $.queries;
      if ($.props.day !== undefined || !AsyncResult.isSuccess(location) || !AsyncResult.isSuccess(schedule)) return next;

      // The URL and query key stay the same when today rolls over at the park.
      const { timezone } = location.value;
      return dayOf(DateTime.makeUnsafe(schedule.timestamp), timezone) === dayOf(now, timezone) || schedule.waiting
        ? next
        : next.run(RefreshToday.make({ id: $.props.id }).pipe(Command.asNoop));
    },
    SlotChosen: ($, { startsAt }) => {
      const chosen = $.evolve({ visit: () => ({ startsAt: Option.some(startsAt), open: true }) });

      return Option.match($.props.session, {
        onNone: () => chosen.run(Router.push(Routes, Routes.SignIn()).pipe(Command.asNoop)),
        onSome: () => chosen,
      });
    },
    VisitClosed: ($) => $.evolve({ visit: (visit) => ({ ...visit, open: false }) }),
    DetailsRequested: ($) => $.evolve({ details: () => true }),
    DetailsClosed: ($) => $.evolve({ details: () => false }),
    // Replaces the history entry, so Back leaves the park however many days were browsed.
    DayChanged: ($, { day }) =>
      $.run(
        Router.replace(Routes, Routes.Location({ params: { id: $.props.id }, search: { day } })).pipe(Command.asNoop),
      ),
  },
  view: (h, { now, visit, details }) => {
    const { session } = h.props;
    const page = h.main.class("page park");
    const heading = h.div.class("park__heading");
    const schedule = h.section.class("park__schedule").key("schedule").attr("aria-label", "Schedule");
    const location = AsyncResult.value(h.queries.location);
    const timezone = Option.match(location, {
      onNone: () => Option.getOrElse(catalogTimezone(h.props.id), DateTime.zoneMakeLocal),
      onSome: (location) => location.timezone,
    });
    const today = dayOf(now, timezone);
    const day = h.props.day ?? today;
    // Native links work before hydration. Once mounted, replace the current history entry.
    const dayLink = (target: Day) => {
      const day = target === today ? undefined : target;
      return {
        href: Routes.Location.href({ params: { id: h.props.id }, search: { day } }),
        message: Message.DayChanged({ day }),
      };
    };
    const dayBar = DayBar(h, {
      ...dayLabel(day, today),
      previous: dayLink(addDays(day, -1)),
      next: dayLink(addDays(day, 1)),
    });

    const slots = Schedule(h, {
      key: day,
      props: { timezone, day, now, session, events: h.queries.schedule, canJoin: Option.isSome(location) },
      onEmit: {
        TodayRequested: () => Message.DayChanged({ day: undefined }),
        SlotChosen: ({ startsAt }) => Message.SlotChosen({ startsAt }),
      },
    });

    return AsyncResult.builder(h.queries.location)
      // Comes first, because MatchQueryState would keep showing a park that has since been removed.
      .onErrorTag("LocationNotFound", () => NotFound(h, {}))
      .orElse(() =>
        MatchQueryState(h.queries.location, {
          onInitial: () =>
            page.children(
              heading.children(
                PendingPageHead(h),
                h.span.class("sr-only").attr("role", "status").children("Loading park…"),
              ),
              schedule.children(dayBar, slots),
            ),
          onFailure: () =>
            page.children(
              PageHead(h, { title: "Park unavailable" }),
              Feedback(h, "We couldn’t load the park. Please refresh the page."),
            ),
          onSuccess: (location) =>
            page.children(
              heading.children(
                LocationHeader(h, {
                  props: { location, detailsId: DETAILS_ID },
                  onEmit: { DetailsRequested: () => Message.DetailsRequested() },
                }),
              ),
              schedule.children(
                dayBar,
                slots,
                Option.match(session, {
                  onNone: () => null,
                  onSome: (user) =>
                    VisitSheet(h, {
                      props: { location, user, now, events: h.queries.schedule, ...visit },
                      slots: { guestForm: h.div.children(h.children.guestForm()) },
                      onEmit: { Closed: () => Message.VisitClosed() },
                    }),
                }),
              ),
              LocationDetails(h, {
                id: DETAILS_ID,
                location,
                open: details,
                onClose: Message.DetailsClosed(),
              }),
            ),
        }),
      );
  },
}).pipe(Component.provide(Layer.merge(LocationByIdQuery.layer, ScheduleQuery.layer), { server: false }));
