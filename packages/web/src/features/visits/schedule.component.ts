import { floorToHalfHour } from "@pawtiful/core/lib/schema";
import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import type { EventWithVisits } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, DateTime, Equal, Match, Option, Schema } from "effect";
import { Component, Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";

import { Day, dayOf, dayRange, isPast, minuteOfDay, slotsOf } from "../../lib/visits/day.js";
import { ScheduleQuery } from "../../lib/visits/schedule.query.js";
import { Feedback } from "../../ui/Feedback.js";
import { Loading } from "../../ui/Loading.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";
import { countLabel, GuestRow, MinuteOfDay, Slot, timeLabel } from "../../ui/Slot.js";
import { NowLine, NowPill, PillTarget, TrackNow } from "./now.component.js";
import { type WhoEntry, WhoList } from "./who-list.component.js";

const EMPTY_DAY_OPENS_AT = 7 * 60;
const WIDE_GUESTS = 12;

const Message = UiSchema.TaggedEnum({
  WhoRequested: { trigger: Schema.NullOr(Schema.String) },
  WhoClosed: {},
  PillChanged: { target: PillTarget },
  PillPressed: { to: MinuteOfDay },
  TodayPressed: {},
});

const ScheduleEvents = UiSchema.TaggedEnum({ TodayRequested: {} });

const attendees = (event: Option.Option<EventWithVisits>): readonly WhoEntry[] =>
  Array.flatMap(Option.match(event, { onNone: () => [], onSome: ({ visits }) => visits }), ({ guests, user }) =>
    Array.map(guests, (guest) => ({ guest, user: { kind: "other" as const, name: user.displayName } })),
  );

const triggerId = (startsAt: DateTime.Utc) => `slot-${String(DateTime.toEpochMillis(startsAt))}`;

const slotBefore = (minutes: number) => Math.max(0, minutes - 30);

/** One day at a park, half hour by half hour. Key it by day, so each day opens at its own time. */
export const Schedule = Html.component({
  name: "Schedule",
  props: Schema.Struct({ location: Location, day: Day, now: Schema.DateTimeUtc }),
  queries: {
    events: {
      query: ScheduleQuery,
      args: ({ props: { location, day } }) => ({
        params: { locationId: location.id },
        query: dayRange(day, location.timezone),
      }),
    },
  },
  model: Schema.Struct({
    // The trigger outlasts the open popover, so the list doesn't empty while it fades out.
    who: Schema.Struct({ trigger: Schema.NullOr(Schema.String), open: Schema.Boolean }),
    // The target outlasts the shown pill, so its words don't change while it fades out.
    pill: Schema.Struct({ target: PillTarget, shown: Schema.Boolean }),
    scroll: Schema.Struct({ to: MinuteOfDay, count: Schema.Finite }),
  }),
  message: Message,
  events: ScheduleEvents,
}).make({
  init: () => ({
    who: { trigger: null, open: false },
    pill: { target: "none" as const, shown: false },
    scroll: { to: 0, count: 0 },
  }),
  update: {
    WhoRequested: ($, { trigger }) => $.evolve({ who: () => ({ trigger, open: true }) }),
    WhoClosed: ($) => $.evolve({ who: ({ trigger }) => ({ trigger, open: false }) }),
    PillChanged: ($, { target }) =>
      $.evolve({
        pill: (pill) =>
          Match.value(target).pipe(
            Match.when("none", () => ({ ...pill, shown: false })),
            Match.whenOr("above", "below", "next", (target) => ({ target, shown: true })),
            Match.exhaustive,
          ),
      }),
    PillPressed: ($, { to }) =>
      $.evolve({ scroll: ({ count }) => ({ to, count: count + 1 }), who: ({ trigger }) => ({ trigger, open: false }) }),
    TodayPressed: ($) => $.emit(ScheduleEvents.TodayRequested()),
  },
  view: (h, { who, pill, scroll }) => {
    const { location: { timezone }, day, now } = h.props;
    const today = dayOf(now, timezone);
    const isToday = day === today;

    const List = (events: readonly EventWithVisits[]) => {
      const slots = Array.map(slotsOf(day, timezone), (startsAt) => ({
        past: isPast(startsAt, now),
        id: triggerId(startsAt),
        start: minuteOfDay(startsAt, timezone),
        entries: attendees(Array.findFirst(events, (event) => Equal.equals(event.startsAt, startsAt))),
      }));
      const shown = Array.findFirst(slots, ({ id }) => id === who.trigger);
      const openAt = isToday
        ? slotBefore(minuteOfDay(floorToHalfHour(now), timezone))
        : Option.match(Array.findFirst(slots, ({ entries }) => entries.length > 0), {
            onNone: () => EMPTY_DAY_OPENS_AT,
            onSome: ({ start }) => slotBefore(start),
          });
      const next = Array.findFirst(slots, ({ past, entries }) => isToday && !past && entries.length > 0);
      const toNow = { label: "Now", onPress: Message.PillPressed({ to: openAt }) };

      return Popover(h, {
        props: { open: who.open, triggerId: who.trigger, side: "bottom", align: "start", sideOffset: 4 },
        onEmit: {
          RequestedOpen: ({ triggerId }) => Message.WhoRequested({ trigger: triggerId }),
          RequestedClose: () => Message.WhoClosed(),
          Settled: () => undefined,
        },
        view: (popover) => {
          const SlotRow = ({ past, id, start, entries }: (typeof slots)[number]) =>
            Slot(h, {
              start,
              past,
              guests: Array.map(entries, ({ guest }) => guest),
              join: null,
              guestRow: Array.match(entries, {
                onEmpty: () => undefined,
                onNonEmpty: (entries) =>
                  popover.trigger({
                    element: GuestRow(h, {
                      guests: Array.map(entries, ({ guest }) => guest),
                      wideMax: WIDE_GUESTS,
                      time: timeLabel(start),
                      past,
                      expanded: who.open && who.trigger === id,
                    }).attr("id", id),
                  }),
              }),
            }).key(id);

          const list = h.div.class("slot-list").onMount(
            TrackNow({ openAt, nextAt: Option.getOrNull(Option.map(next, ({ start }) => start)), scroll }).pipe(
              Mount.map((target) => Message.PillChanged({ target })),
            ),
          );
          const [before, after] = Array.span(slots, ({ past }) => past);

          return h.div.style({ display: "contents" }).children(
            // Scrolling closes who's going, because it would ride over the day bar with its row.
            (who.open ? list.on("scroll", Message.WhoClosed()) : list).children(
              ...Array.map(before, SlotRow),
              isToday && NowLine(h, minuteOfDay(now, timezone)).key("now"),
              ...Array.map(after, SlotRow),
            ),
            isToday &&
              NowPill(h, {
                shown: pill.shown,
                ...Match.value(pill.target).pipe(
                  Match.when("above", () => ({ direction: "up", ...toNow }) as const),
                  Match.whenOr("below", "none", () => ({ direction: "down", ...toNow }) as const),
                  Match.when("next", () => ({
                    direction: "down" as const,
                    ...Option.match(next, {
                      onNone: () => toNow,
                      onSome: ({ start, entries }) => ({
                        label: `${countLabel(entries.length)} at ${timeLabel(start)}`,
                        onPress: Message.PillPressed({ to: slotBefore(start) }),
                      }),
                    }),
                  })),
                  Match.exhaustive,
                ),
              }),
            popover.portal(h.div)?.children(
              popover.positioner(h.div).children(
                popover
                  .popup(h.div.class("who-pop"))
                  .attr("aria-label", "Who’s going")
                  .children(Option.match(shown, { onNone: () => [], onSome: ({ entries }) => WhoList(h, entries) })),
              ),
            ),
          );
        },
      });
    };

    return h.div.class("schedule").children(
      MatchQueryState(h.queries.events, {
        onInitial: () => Loading(h, "Loading visits…"),
        onFailure: () => Feedback(h, "We couldn’t load the visits for this day. Please refresh the page."),
        onSuccess: List,
      }),
      !isToday &&
        NowPill(h, {
          direction: day < today ? "right" : "left",
          shown: true,
          label: "Today",
          onPress: Message.TodayPressed(),
        }),
    );
  },
}).pipe(Component.provide(ScheduleQuery.layer));
