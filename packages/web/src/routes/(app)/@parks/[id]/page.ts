import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Option, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Router, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { LocationHeader } from "../../../../features/locations/header.component.js";
import { DayBar } from "../../../../features/visits/day-bar.component.js";
import { Schedule } from "../../../../features/visits/schedule.component.js";
import { User } from "../../../../lib/auth/schema.js";
import { PageHead, PendingPageHead } from "../../../../lib/layout/page-head.component.js";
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
});

export const LocationPage = Html.component({
  name: "LocationPage",
  props: Schema.Struct({ id: LocationId, day: Schema.UndefinedOr(Day), session: Schema.Option(User) }),
  queries: {
    location: { query: LocationByIdQuery, restore: false, args: ({ props: { id } }) => ({ params: { locationId: id } }) },
  },
  model: Schema.Struct({ now: Schema.Option(Schema.DateTimeUtc) }),
  message: Message,
  restore: false,
}).make({
  init: () => ({ now: Option.none() }),
  head: ({ queries }) => [
    Head.title(
      Option.match(AsyncResult.value(queries.location), { onNone: () => "Park", onSome: ({ title }) => title }),
    ),
  ],
  subscriptions: () => [
    Subscription.make("clock", currentMinute.pipe(Stream.map((now) => Message.MinuteChanged({ now })))),
  ],
  update: {
    MinuteChanged: ($, { now }) => $.set({ now: Option.some(now) }),
    // Replaces the history entry, so Back leaves the park however many days were browsed.
    DayChanged: ($, { day }) =>
      $.run(
        Router.replace(Routes, Routes.Location({ params: { id: $.props.id }, search: { day } })).pipe(Command.asNoop),
      ),
  },
  view: (h, { now }) => {
    const page = h.main.class("page park");

    return AsyncResult.builder(h.queries.location)
      // Comes first, because MatchQueryState would keep showing a park that has since been removed.
      .onErrorTag("LocationNotFound", () => NotFound(h, {}))
      .orElse(() =>
        MatchQueryState(h.queries.location, {
          onInitial: () => page.children(PendingPageHead(h), Loading(h, "Loading park…")),
          onFailure: () =>
            page.children(
              PageHead(h, { title: "Park unavailable" }),
              Feedback(h, "We couldn’t load the park. Please refresh the page."),
            ),
          onSuccess: (location) =>
            page.children(
              LocationHeader(h, { props: { location } }),
              Option.match(now, {
                onNone: () => null,
                onSome: (now) => {
                  const today = dayOf(now, location.timezone);
                  const day = h.props.day ?? today;
                  const show = (day: Day) => Message.DayChanged({ day: day === today ? undefined : day });

                  return h.section.class("park__schedule").attr("aria-label", "Schedule").children(
                    DayBar(h, {
                      ...dayLabel(day, today),
                      onPrevious: show(addDays(day, -1)),
                      onNext: show(addDays(day, 1)),
                    }),
                    Schedule(h, {
                      key: day,
                      props: { location, day, now },
                      onEmit: { TodayRequested: () => show(today) },
                    }),
                  );
                },
              }),
            ),
        }),
      );
  },
}).pipe(Component.provide(LocationByIdQuery.layer, { server: false }));
