import { floorToHalfHour } from "@pawtiful/core/lib/schema";
import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import type { EventWithVisits, VisitAttendee } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, DateTime, Match, Option, Order, Schema } from "effect";
import { Component, Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";

import { User } from "../../lib/auth/schema.js";
import { addDays, Day, dayLabel, dayOf, dayRange, isPast, minuteOfDay, slotsOf } from "../../lib/visits/day.js";
import { eventAt, ScheduleQuery } from "../../lib/visits/schedule.query.js";
import { Button } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { Loading } from "../../ui/Loading.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";
import { GuestRow, Slot, timeLabel } from "../../ui/Slot.js";
import { NowLine, NowPill, NowSide, TrackNow } from "./now.component.js";
import { type WhoEntry, WhoList } from "./who-list.component.js";

const EMPTY_DAY_OPENS_AT = 7 * 60;

const Message = UiSchema.TaggedEnum({
  WhoRequested: { trigger: Schema.NullOr(Schema.String) },
  WhoClosed: {},
  NowMoved: { side: NowSide },
  NowPressed: {},
  DayPressed: { day: Day },
  JoinPressed: { startsAt: Schema.DateTimeUtc },
});

const ScheduleEvents = UiSchema.TaggedEnum({ DayRequested: { day: Day }, SlotChosen: { startsAt: Schema.DateTimeUtc } });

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

const hourBefore = (minutes: number) => Math.max(0, minutes - 60);

/** One day at a park, half hour by half hour. Key it by day, so each day opens at its own time. */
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
    side: NowSide,
    returns: Schema.Finite,
  }),
  message: Message,
  events: ScheduleEvents,
}).make({
  init: () => ({ who: { trigger: null, open: false }, side: "visible" as const, returns: 0 }),
  update: {
    WhoRequested: ($, { trigger }) => $.evolve({ who: () => ({ trigger, open: true }) }),
    WhoClosed: ($) => $.evolve({ who: ({ trigger }) => ({ trigger, open: false }) }),
    NowMoved: ($, { side }) => $.evolve({ side }),
    NowPressed: ($) =>
      $.evolve({ returns: (returns) => returns + 1, who: ({ trigger }) => ({ trigger, open: false }) }),
    DayPressed: ($, { day }) => $.emit(ScheduleEvents.DayRequested({ day })),
    JoinPressed: ($, { startsAt }) => $.emit(ScheduleEvents.SlotChosen({ startsAt })),
  },
  view: (h, { who, side, returns }) => {
    const { location: { timezone }, day, now, session } = h.props;
    const today = dayOf(now, timezone);
    const isToday = day === today;
    const current = floorToHalfHour(now);

    const DayPage = (day: Day, icon: "chevronLeft" | "chevronRight") =>
      Button(h, { variant: "ghost", icon, label: dayLabel(day, today).label, onPress: Message.DayPressed({ day }) });

    const List = (events: readonly EventWithVisits[]) => {
      const slots = Array.map(slotsOf(day, timezone), (startsAt) => {
        const visits = Option.match(eventAt(startsAt, events), { onNone: () => [], onSome: ({ visits }) => visits });

        return {
          startsAt,
          id: triggerId(startsAt),
          start: minuteOfDay(startsAt, timezone),
          going: Array.some(visits, isYours(session)),
          entries: attendees(visits, session),
        };
      });
      const shown = Array.findFirst(slots, ({ id }) => id === who.trigger);

      const currentStart = minuteOfDay(current, timezone);
      const openAt = isToday
        ? hourBefore(currentStart)
        : Option.match(Array.findFirst(slots, ({ entries }) => entries.length > 0), {
            onNone: () => EMPTY_DAY_OPENS_AT,
            onSome: ({ start }) => hourBefore(start),
          });

      return Popover(h, {
        props: { open: who.open, triggerId: who.trigger, side: "bottom", align: "start", sideOffset: 4 },
        onEmit: {
          RequestedOpen: ({ triggerId }) => Message.WhoRequested({ trigger: triggerId }),
          RequestedClose: () => Message.WhoClosed(),
          Settled: () => undefined,
        },
        view: (popover) => {
          const SlotRow = ({ startsAt, id, start, going, entries }: (typeof slots)[number]) => {
            const past = isPast(startsAt, now);

            return Slot(h, {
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
                      time: timeLabel(start),
                      past,
                      expanded: who.open && who.trigger === id,
                    }).attr("id", id),
                  }),
              }),
            }).class(start === openAt && "slot--opening").key(id);
          };

          const list = h.div.class("slot-list").onMount(
            TrackNow({ openAt, returnTo: Math.max(0, currentStart - 30), returns }).pipe(
              Mount.map((side) => Message.NowMoved({ side })),
            ),
          );
          const [before, after] = Array.span(slots, ({ startsAt }) => isPast(startsAt, now));

          return h.div.style({ display: "contents" }).children(
            // Scrolling closes who's going; otherwise the popover rides over the header with its row.
            (who.open ? list.on("scroll", Message.WhoClosed()) : list).children(
              ...Array.map(before, SlotRow),
              isToday && NowLine(h, minuteOfDay(now, timezone)).key("now"),
              ...Array.map(after, SlotRow),
              h.nav.class("day-pages").key("pages").attr("aria-label", "Other days").children(
                DayPage(addDays(day, -1), "chevronLeft"),
                DayPage(addDays(day, 1), "chevronRight"),
              ),
            ),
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

    const Pill = isToday
      ? NowPill(h, {
          ...Match.value(side).pipe(
            Match.when("above", () => ({ direction: "up", shown: true }) as const),
            Match.when("below", () => ({ direction: "down", shown: true }) as const),
            Match.when("visible", () => ({ direction: "down", shown: false }) as const),
            Match.exhaustive,
          ),
          onPress: Message.NowPressed(),
        })
      : NowPill(h, {
          direction: day < today ? "right" : "left",
          shown: true,
          label: "Today",
          onPress: Message.DayPressed({ day: today }),
        });

    return h.div.class("schedule").children(
      MatchQueryState(h.queries.events, {
        onInitial: () => Loading(h, "Loading visits…"),
        onFailure: () => Feedback(h, "We couldn’t load the visits for this day. Please refresh the page."),
        onSuccess: List,
      }),
      Pill,
    );
  },
}).pipe(Component.provide(ScheduleQuery.layer));
