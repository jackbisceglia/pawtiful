import { Day } from "@pawtiful/core/lib/schema";
import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { DateTime, Layer, Option, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Router, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { GuestForm } from "../../../../features/guests/form.component.js";
import { LocationHeader } from "../../../../features/locations/header.component.js";
import { DayBar, PendingDayBar } from "../../../../features/visits/day-bar.component.js";
import { PendingSlots, Schedule } from "../../../../features/visits/schedule.component.js";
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

const Message = UiSchema.TaggedEnum({
  MinuteChanged: { now: Schema.DateTimeUtc },
  DayChanged: { day: Schema.UndefinedOr(Day) },
  SlotChosen: { startsAt: Schema.DateTimeUtc },
  VisitClosed: {},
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
    now: Schema.Option(Schema.DateTimeUtc),
    // The time outlasts the open sheet, so its words don't disappear while it closes.
    visit: Schema.Struct({ startsAt: Schema.Option(Schema.DateTimeUtc), open: Schema.Boolean }),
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
  init: () => ({ now: Option.none(), visit: { startsAt: Option.none(), open: false } }),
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
      const next = $.evolve({ now: () => Option.some(now) });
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
    // Replaces the history entry, so Back leaves the park however many days were browsed.
    DayChanged: ($, { day }) =>
      $.run(
        Router.replace(Routes, Routes.Location({ params: { id: $.props.id }, search: { day } })).pipe(Command.asNoop),
      ),
  },
  view: (h, { now, visit }) => {
    const { session } = h.props;
    const page = h.main.class("page park");
    const schedule = h.section.class("park__schedule").key("schedule").attr("aria-label", "Schedule");
    const dayBar = (today: Day) => {
      const day = h.props.day ?? today;
      const show = (target: Day) => Message.DayChanged({ day: target === today ? undefined : target });

      return DayBar(h, {
        ...dayLabel(day, today),
        onPrevious: show(addDays(day, -1)),
        onNext: show(addDays(day, 1)),
      });
    };
    const pendingSchedule = () =>
      schedule.children(
        Option.match(Option.all([now, catalogTimezone(h.props.id)]), {
          onNone: () => PendingDayBar(h),
          onSome: ([instant, timezone]) => dayBar(dayOf(instant, timezone)),
        }),
        PendingSlots(h),
      );

    return AsyncResult.builder(h.queries.location)
      // Comes first, because MatchQueryState would keep showing a park that has since been removed.
      .onErrorTag("LocationNotFound", () => NotFound(h, {}))
      .orElse(() =>
        MatchQueryState(h.queries.location, {
          onInitial: () => page.children(PendingPageHead(h), pendingSchedule()),
          onFailure: () =>
            page.children(
              PageHead(h, { title: "Park unavailable" }),
              Feedback(h, "We couldn’t load the park. Please refresh the page."),
            ),
          onSuccess: (location) =>
            page.children(
              LocationHeader(h, { props: { location } }),
              Option.match(now, {
                onNone: pendingSchedule,
                onSome: (now) => {
                  const today = dayOf(now, location.timezone);
                  const day = h.props.day ?? today;

                  return schedule.children(
                    dayBar(today),
                    Schedule(h, {
                      key: day,
                      props: { location, day, now, session, events: h.queries.schedule },
                      onEmit: {
                        TodayRequested: () => Message.DayChanged({ day: undefined }),
                        SlotChosen: ({ startsAt }) => Message.SlotChosen({ startsAt }),
                      },
                    }),
                    Option.match(session, {
                      onNone: () => null,
                      onSome: (user) =>
                        VisitSheet(h, {
                          props: { location, user, now, events: h.queries.schedule, ...visit },
                          slots: { guestForm: h.div.children(h.children.guestForm()) },
                          onEmit: { Closed: () => Message.VisitClosed() },
                        }),
                    }),
                  );
                },
              }),
            ),
        }),
      );
  },
}).pipe(Component.provide(Layer.merge(LocationByIdQuery.layer, ScheduleQuery.layer), { server: false }));
