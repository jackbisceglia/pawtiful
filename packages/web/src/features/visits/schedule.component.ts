import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import type { EventWithVisits, VisitAttendee } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, DateTime, Effect, Option, Order, Schema, Stream } from "effect";
import { Component, Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";

import { User } from "../../lib/auth/schema.js";
import { Day, dayOf, dayRange, isPast, minuteOfDay, slotsOf } from "../../lib/visits/day.js";
import { eventAt, ScheduleQuery } from "../../lib/visits/schedule.query.js";
import { Feedback } from "../../ui/Feedback.js";
import { Loading } from "../../ui/Loading.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";
import { GuestRow, Slot, timeLabel } from "../../ui/Slot.js";
import { NowLine, NowPill } from "./now.component.js";
import { type WhoEntry, WhoList } from "./who-list.component.js";

const DAY_STARTS_AT = 6 * 60;
const FEWEST_SLOTS = 6;
const WIDE_GUESTS = 12;

const Message = UiSchema.TaggedEnum({
  WhoRequested: { trigger: Schema.NullOr(Schema.String) },
  WhoClosed: {},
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

/** Brings the start of a newly opened day back under the day bar. */
const ShowStart = Mount.make("ShowStart", {}, (node: HTMLElement) =>
  Effect.sync(() => {
    if (node.getBoundingClientRect().top < 0) node.scrollIntoView();

    return Component.noop;
  }),
);

const PageScrolled = Mount.makeStream("PageScrolled", {}, (node: HTMLElement) =>
  Stream.fromEventListener(node.ownerDocument, "scroll"),
);

const triggerId = (startsAt: DateTime.Utc) => `slot-${String(DateTime.toEpochMillis(startsAt))}`;

/** One day at a park, half hour by half hour. Today starts at now. Key it by day, so each day opens at its start. */
export const Schedule = Html.component({
  name: "Schedule",
  props: Schema.Struct({ location: Location, day: Day, now: Schema.DateTimeUtc, session: Schema.Option(User) }),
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
  }),
  message: Message,
  events: ScheduleEvents,
}).make({
  init: () => ({ who: { trigger: null, open: false } }),
  update: {
    WhoRequested: ($, { trigger }) => $.evolve({ who: () => ({ trigger, open: true }) }),
    WhoClosed: ($) => $.evolve({ who: ({ trigger }) => ({ trigger, open: false }) }),
    TodayPressed: ($) => $.emit(ScheduleEvents.TodayRequested()),
    JoinPressed: ($, { startsAt }) => $.emit(ScheduleEvents.SlotChosen({ startsAt })),
  },
  view: (h, { who }) => {
    const { location: { timezone }, day, now, session } = h.props;
    const today = dayOf(now, timezone);
    const isToday = day === today;

    const List = (events: readonly EventWithVisits[]) => {
      const all = Array.map(slotsOf(day, timezone), (startsAt) => {
        const visits = Option.match(eventAt(startsAt, events), { onNone: () => [], onSome: ({ visits }) => visits });

        return {
          startsAt,
          past: isPast(startsAt, now),
          id: triggerId(startsAt),
          start: minuteOfDay(startsAt, timezone),
          going: Array.some(visits, isYours(session)),
          entries: attendees(visits, session),
        };
      });
      const fromStart = Array.dropWhile(all, ({ start, past, entries }) =>
        isToday ? past : start < DAY_STARTS_AT && entries.length === 0,
      );
      const slots = Array.takeRight(all, Math.max(FEWEST_SLOTS, fromStart.length));
      const shown = Array.findFirst(slots, ({ id }) => id === who.trigger);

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

          const [before, after] = Array.span(slots, ({ past }) => past);

          return h.div.style({ display: "contents" }).children(
            h.div.class("slot-list").children(
              ...Array.map(before, SlotRow),
              isToday && NowLine(h, minuteOfDay(now, timezone)).key("now"),
              ...Array.map(after, SlotRow),
            ),
            popover.portal(h.div)?.children(
              popover.positioner(h.div).children(
                popover
                  // Closes on scroll, because it would ride over the day bar with its row.
                  .popup(h.div.class("who-pop").onMount(PageScrolled().pipe(Mount.map(() => Message.WhoClosed()))))
                  .attr("aria-label", "Who’s going")
                  .children(Option.match(shown, { onNone: () => [], onSome: ({ entries }) => WhoList(h, entries) })),
              ),
            ),
          );
        },
      });
    };

    return h.div.class("schedule").onMount(ShowStart()).children(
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
