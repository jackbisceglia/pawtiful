import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Option, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Router, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { GuestForm } from "../../../../features/guests/form.component.js";
import { LocationHeader } from "../../../../features/locations/header.component.js";
import { DayBar } from "../../../../features/visits/day-bar.component.js";
import { DayEnd } from "../../../../features/visits/day-end.component.js";
import { Schedule } from "../../../../features/visits/schedule.component.js";
import { VisitSheet } from "../../../../features/visits/visit-sheet.component.js";
import { User } from "../../../../lib/auth/schema.js";
import { PageHead } from "../../../../lib/layout/page-head.component.js";
import { LocationByIdQuery } from "../../../../lib/locations/by-id.query.js";
import { currentMinute } from "../../../../lib/visits/clock.js";
import { addDays, Day, dayLabel, dayOf } from "../../../../lib/visits/day.js";
import { Feedback } from "../../../../ui/Feedback.js";
import { Loading } from "../../../../ui/Loading.js";
import { MatchQueryState } from "../../../../ui/MatchQueryState.js";
import { Routes } from "../../../index.js";
import { NotFound } from "./not-found.component.js";

const Message = UiSchema.TaggedEnum({
  MinuteChanged: { now: Schema.DateTimeUtc },
  DayChanged: { day: Schema.UndefinedOr(Day) },
  SlotChosen: { startsAt: Schema.DateTimeUtc },
  SignInDismissed: {},
  VisitClosed: {},
  VisitMoved: { day: Schema.UndefinedOr(Day) },
  GuestRequested: {},
  GuestAdded: {},
});

// Replaces the history entry, so Back leaves the park however many days were browsed.
const showDay = (id: LocationId, day: Day | undefined) =>
  Router.replace(Routes, Routes.Location({ params: { id }, search: { day } })).pipe(Command.asNoop);

export const LocationPage = Html.component({
  name: "LocationPage",
  props: Schema.Struct({
    id: LocationId,
    day: Schema.UndefinedOr(Day),
    session: Schema.Option(User),
    signingIn: Schema.Boolean,
  }),
  queries: { location: { query: LocationByIdQuery, args: ({ props: { id } }) => ({ params: { locationId: id } }) } },
  model: Schema.Struct({
    now: Schema.Option(Schema.DateTimeUtc),
    visit: Schema.Struct({
      startsAt: Schema.Option(Schema.DateTimeUtc),
      open: Schema.Boolean,
      addingGuest: Schema.Boolean,
    }),
  }),
  message: Message,
  restore: false,
}).make({
  init: () => ({ now: Option.none(), visit: { startsAt: Option.none(), open: false, addingGuest: false } }),
  onPropsChange: (props, previous) =>
    previous.signingIn && !props.signingIn && Option.isNone(props.session) ? Message.SignInDismissed() : undefined,
  head: ({ queries }) => [
    Head.title(
      Option.match(AsyncResult.value(queries.location), { onNone: () => "Park", onSome: ({ title }) => title }),
    ),
  ],
  subscriptions: () => [
    Subscription.make("clock", currentMinute.pipe(Stream.map((now) => Message.MinuteChanged({ now })))),
  ],
  update: {
    MinuteChanged: ($, { now }) => $.evolve({ now: () => Option.some(now) }),
    SlotChosen: ($, { startsAt }) => {
      const step = $.evolve({ visit: () => ({ startsAt: Option.some(startsAt), open: true, addingGuest: false }) });

      return Option.isSome($.props.session)
        ? step
        : step.run(Router.push(Routes, Routes.SignIn()).pipe(Command.asNoop));
    },
    SignInDismissed: ($) => $.evolve({ visit: (visit) => ({ ...visit, open: false }) }),
    VisitClosed: ($) => $.evolve({ visit: (visit) => ({ ...visit, open: false }) }),
    GuestRequested: ($) => $.evolve({ visit: (visit) => ({ ...visit, addingGuest: true }) }),
    GuestAdded: ($) => $.evolve({ visit: (visit) => ({ ...visit, addingGuest: false }) }),
    VisitMoved: ($, { day }) =>
      $.evolve({ visit: (visit) => ({ ...visit, open: false }) }).run(showDay($.props.id, day)),
    DayChanged: ($, { day }) => $.run(showDay($.props.id, day)),
  },
  view: (h, { now, visit }) => {
    const { session } = h.props;
    const page = h.main.class("page park");

    return AsyncResult.builder(h.queries.location)
      // Comes first, because MatchQueryState would keep showing a park that has since been removed.
      .onErrorTag("LocationNotFound", () => NotFound(h, {}))
      .orElse(() =>
        MatchQueryState(h.queries.location, {
          onInitial: () => page.children(PageHead(h, { title: "Park" }), Loading(h, "Loading park…")),
          onFailure: () =>
            page.children(
              PageHead(h, { title: "Park" }),
              Feedback(h, "We couldn’t load the park. Please refresh the page."),
            ),
          onSuccess: (location) =>
            page.children(
              LocationHeader(h, { props: { location, session } }),
              Option.match(now, {
                onNone: () => null,
                onSome: (now) => {
                  const today = dayOf(now, location.timezone);
                  const day = h.props.day ?? today;
                  const nextDay = addDays(day, 1);
                  const show = (day: Day) => Message.DayChanged({ day: day === today ? undefined : day });

                  return h.section.class("card park__schedule").attr("aria-label", "Schedule").children(
                    DayBar(h, {
                      ...dayLabel(day, today),
                      onPrevious: show(addDays(day, -1)),
                      onNext: show(nextDay),
                    }),
                    Schedule(h, {
                      key: day,
                      props: { location, day, now, session },
                      onEmit: {
                        DayRequested: ({ day }) => show(day),
                        SlotChosen: ({ startsAt }) => Message.SlotChosen({ startsAt }),
                      },
                    }),
                    DayEnd(h, { ...dayLabel(nextDay, today), onNext: show(nextDay) }),
                    Option.isSome(session) &&
                      VisitSheet(h, {
                        props: { location, session, now, ...visit },
                        slots: { guestForm: GuestForm(h, { onEmit: { GuestAdded: () => Message.GuestAdded() } }) },
                        onEmit: {
                          Closed: () => Message.VisitClosed(),
                          VisitMoved: ({ startsAt }) => {
                            const day = dayOf(startsAt, location.timezone);
                            return Message.VisitMoved({ day: day === today ? undefined : day });
                          },
                          GuestRequested: () => Message.GuestRequested(),
                        },
                      }),
                  );
                },
              }),
            ),
        }),
      );
  },
}).pipe(Component.provide(LocationByIdQuery.layer));
