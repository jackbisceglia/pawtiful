import { Array, Boolean, Match, Option, Schema, String as Str } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog, Popover } from "effect/ui/kit";

import { DayBar } from "../../features/visits/day-bar.component.js";
import { NowLine, NowPill, NowSide, TrackNow } from "../../features/visits/now.component.js";
import { WhoList } from "../../features/visits/who-list.component.js";
import { GuestRow, MinuteOfDay, Slot, timeLabel } from "../../ui/Slot.js";
import { Hero, Note, Section } from "../docs.js";
import { goingAt, NOW, Location, slots } from "../fixtures.js";
import { AboutContent, LocationHeader } from "../schedule.js";

const current = Math.floor(NOW / 30) * 30;
const OPEN_AT = current - 60;
const BACK_TO_NOW_AT = current - 30;
const whoId = (start: MinuteOfDay) => `who-${String(start)}`;
const startOf = (id: string | null) => Option.map(Option.fromNullOr(id), (id) => Number(Str.replace(id, "who-", "")));

const ParkMessage = UiSchema.TaggedEnum({
  ToggledJoin: { start: MinuteOfDay },
  RequestedWho: { triggerId: Schema.NullOr(Schema.String) },
  ClosedWho: {},
  OpenedAbout: {},
  ClosedAbout: {},
  MovedNow: { side: NowSide },
  PressedNow: {},
  Ignored: {},
});

const ParkModel = Schema.Struct({
  joined: Schema.Array(MinuteOfDay),
  who: Schema.NullOr(Schema.String),
  about: Schema.Boolean,
  now: NowSide,
  returns: Schema.Finite,
});

const ParkScreen = Html.component({
  name: "ParkScreen",
  model: ParkModel,
  message: ParkMessage,
}).make({
  init: () => ({ joined: [18 * 60 + 30], who: null, about: false, now: "visible" as const, returns: 0 }),
  update: {
    ToggledJoin: ($, { start }) =>
      $.evolve({
        joined: (joined) =>
          Boolean.match(Array.contains(joined, start), {
            onTrue: () => Array.filter(joined, (s) => s !== start),
            onFalse: () => Array.append(joined, start),
          }),
      }),
    RequestedWho: ($, { triggerId }) => $.evolve({ who: triggerId }),
    ClosedWho: ($) => $.evolve({ who: null }),
    OpenedAbout: ($) => $.evolve({ about: true, who: null }),
    ClosedAbout: ($) => $.evolve({ about: false }),
    MovedNow: ($, { side }) => $.evolve({ now: side }),
    PressedNow: ($) => $.evolve({ returns: (n) => n + 1, who: null }),
    Ignored: ($) => $.model,
  },
  view: (h, model) => {
    const shown = startOf(model.who);
    return h.div.class("device").children(
      LocationHeader(h, { name: Location.name, address: Location.address, onInfo: ParkMessage.OpenedAbout() }),
      DayBar(h, Location.day),
      Popover(h, {
        props: { open: model.who !== null, triggerId: model.who, side: "bottom", align: "start", sideOffset: 4 },
        onEmit: {
          RequestedOpen: ({ triggerId }) => ParkMessage.RequestedWho({ triggerId }),
          RequestedClose: () => ParkMessage.ClosedWho(),
          Settled: () => undefined,
        },
        view: (popover) => {
          const SlotRow = (start: MinuteOfDay) => {
            const past = start + 30 <= NOW;
            const going = goingAt(start, model.joined);
            const guests = Array.map(going, (entry) => entry.guest);
            return Slot(h, {
              start,
              past,
              guests,
              going: Array.contains(model.joined, start),
              onJoin: ParkMessage.ToggledJoin({ start }),
              guestRow: Array.match(guests, {
                onEmpty: () => undefined,
                onNonEmpty: (guests) =>
                  popover.trigger({
                    element: GuestRow(h, {
                      guests,
                      time: timeLabel(start),
                      past,
                      expanded: model.who === whoId(start),
                    }).attr("id", whoId(start)),
                  }),
              }),
            }).key(String(start));
          };
          const list = h.div
            .class("slot-list")
            .onMount(
              TrackNow({ openAt: OPEN_AT, returnTo: BACK_TO_NOW_AT, returns: model.returns }).pipe(
                Mount.map((side) => ParkMessage.MovedNow({ side })),
              ),
            );
          return h.div.style({ display: "contents" }).children(
            // Scrolling closes who's going; otherwise the popover rides over the header with its row.
            Option.match(Option.fromNullOr(model.who), {
              onNone: () => list,
              onSome: () => list.on("scroll", ParkMessage.ClosedWho()),
            }).children(
              ...Array.map(Array.filter(slots, (start) => start < current), SlotRow),
              NowLine(h, NOW).key("now"),
              ...Array.map(Array.filter(slots, (start) => start >= current), SlotRow),
            ),
            popover.portal(h.div)?.children(
              popover.positioner(h.div).children(
                popover
                  .popup(h.div.class("who-pop"))
                  .attr("aria-label", "Who’s going")
                  .children(Option.match(shown, { onNone: () => [], onSome: (start) => WhoList(h, goingAt(start, model.joined)) })),
              ),
            ),
          );
        },
      }),
      NowPill(h, {
        ...Match.value(model.now).pipe(
          Match.when("above", () => ({ direction: "up", shown: true }) as const),
          Match.when("below", () => ({ direction: "down", shown: true }) as const),
          Match.when("visible", () => ({ direction: "down", shown: false }) as const),
          Match.exhaustive,
        ),
        onPress: ParkMessage.PressedNow(),
      }),
      Dialog(h, {
        props: { open: model.about, topLayer: false },
        onEmit: {
          RequestedOpen: () => ParkMessage.OpenedAbout(),
          RequestedClose: () => ParkMessage.ClosedAbout(),
          Settled: () => undefined,
        },
        view: (dialog) =>
          h.div.style({ display: "contents" }).children(
            dialog.portal(h.div)?.children(
              dialog.backdrop(h.div.class("sheet-scrim")),
              dialog
                .popup(h.div.class("sheet"))
                .attr("aria-label", `About ${Location.name}`)
                .children(...AboutContent(h, { ...Location, onDone: ParkMessage.ClosedAbout() })),
            ),
          ),
      }),
    );
  },
});

export const ParkStory = <M>(h: Html.H<M>) => [
  Hero(h, {
    eyebrow: "Screen",
    title: "Park page",
    lead: "The locked prototype, rebuilt only from the components on the other pages. It’s 6:14 PM on Friday, December 18. It should look and behave like the HTML prototype.",
  }),
  h.div.class("stage").children(ParkScreen(h, { key: "park-screen" })),
  Section(
    h,
    { title: "Try" },
    h.ul.class("notes").children(
      Note(h, "check", "Join a slot, or leave 6:30 pm. Only Join joins."),
      Note(h, "check", "Tap a row of dogs for who’s going, with owners."),
      Note(h, "check", "Scroll away from the coral line: the Now pill appears and takes you back."),
      Note(h, "check", "Hover an open slot to walk the paw trail. The info button opens the About sheet."),
    ),
  ),
];
