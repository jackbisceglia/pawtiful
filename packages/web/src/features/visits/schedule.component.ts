import { Day, floorToHalfHour } from "@pawtiful/core/lib/schema";
import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import type { EventWithVisits, VisitAttendee } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, DateTime, Match, Option, Order, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";

import { User } from "../../lib/auth/schema.js";
import { dayOf, isPast, minuteOfDay, slotsOf } from "../../lib/visits/day.js";
import { eventAt, ScheduleQuery } from "../../lib/visits/schedule.query.js";
import { Feedback } from "../../ui/Feedback.js";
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
  JoinPressed: { startsAt: Schema.DateTimeUtc },
});

const ScheduleEvents = UiSchema.TaggedEnum({ TodayRequested: {}, SlotChosen: { startsAt: Schema.DateTimeUtc } });

const isYours = (session: Option.Option<User>) => ({ user }: VisitAttendee) =>
  Option.exists(session, ({ id }) => id === user.id);

/** Everyone's Guests, with the User's own first. */
const attendees = (visits: readonly VisitAttendee[], session: Option.Option<User>): readonly WhoEntry[] => {
  const ownFirst = Array.sortWith(visits, isYours(session), Order.flip(Order.Boolean));

  return Array.flatMap(ownFirst, (visit) => {
    const user = isYours(session)(visit)
      ? { kind: "you" as const }
      : { kind: "other" as const, name: visit.user.displayName };

    return Array.map(visit.guests, (guest) => ({ guest, user }));
  });
};

const triggerId = (startsAt: DateTime.Utc) => `slot-${String(DateTime.toEpochMillis(startsAt))}`;

const slotBefore = (minutes: number) => Math.max(0, minutes - 30);

const LoadingSlots = <M>(h: Html.H<M>) =>
  h.div.class("slot-list").children(
    Array.makeBy(8, () =>
      h.div.class("slot").children(
        h.div.class("slot__top").children(h.span.class("skeleton").style({ width: "4rem", height: "1rem" })),
        h.div.class("slot__line"),
      ),
    ),
  );

export const PendingSchedule = <M>(h: Html.H<M>) =>
  h.div.class("park__schedule park__pending").attr("role", "status").children(
    h.span.class("sr-only").children("Loading park…"),
    h.div.class("day-bar").children(h.span.class("skeleton").style({ width: "8rem", height: "var(--control-md)" })),
    h.div.class("schedule").children(LoadingSlots(h)),
  );

/** One day at a park, half hour by half hour. Key it by day, so each day opens at its own time. */
export const Schedule = Html.component({
  name: "Schedule",
  props: Schema.Struct({
    location: Location,
    day: Day,
    now: Schema.DateTimeUtc,
    session: Schema.Option(User),
    events: AsyncResult.Schema(ScheduleQuery),
  }),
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
    JoinPressed: ($, { startsAt }) => $.emit(ScheduleEvents.SlotChosen({ startsAt })),
  },
  view: (h, { who, pill, scroll }) => {
    const { location: { timezone }, day, now, session } = h.props;
    const today = dayOf(now, timezone);
    const isToday = day === today;

    const List = (events: readonly EventWithVisits[] | undefined) => {
      const pending = events === undefined;
      const slots = Array.map(slotsOf(day, timezone), (startsAt) => {
        const visits = Option.match(eventAt(startsAt, events ?? []), { onNone: () => [], onSome: ({ visits }) => visits });

        return {
          startsAt,
          past: isPast(startsAt, now),
          id: triggerId(startsAt),
          start: minuteOfDay(startsAt, timezone),
          going: Array.some(visits, isYours(session)),
          entries: attendees(visits, session),
        };
      });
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
          const SlotRow = ({ startsAt, past, id, start, going, entries }: (typeof slots)[number]) =>
            Slot(h, {
              start,
              past,
              pending,
              guests: Array.map(entries, ({ guest }) => guest),
              going,
              onJoin: Message.JoinPressed({ startsAt }),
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
            pending && h.span.class("sr-only").attrs({ role: "status", "aria-label": "Loading visits…" }).children("Loading visits…"),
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
      MatchQueryState(h.props.events, {
        onInitial: () => List(undefined),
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
});
