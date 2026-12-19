import { Schema } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog, Popover } from "effect/ui/kit";

import {
  AboutContent,
  DayBar,
  DogRow,
  NowLine,
  NowPill,
  NowSide,
  LocationHeader,
  Slot,
  timeLabel,
  TrackNow,
  WhoList,
} from "../../ui/Schedule.js";
import { Hero, Note, Section } from "../docs.js";
import { goingAt, NOW, park, slots } from "../fixtures.js";

/* The park page prototype, rebuilt from the design-system components.
 * Compare with tools/design-system/explorations/2026-12-18-slots-minimal. */

const current = Math.floor(NOW / 30) * 30;
/** On load the list opens an hour before now; the Now pill goes back to half an hour before. */
const OPEN_AT = current - 60;
const BACK_TO_NOW_AT = current - 30;
const whoId = (start: number) => `who-${String(start)}`;
const startOf = (id: string | null) => (id === null ? null : Number(id.replace("who-", "")));

const ParkMessage = UiSchema.TaggedEnum({
  ToggledJoin: { start: Schema.Finite },
  RequestedWho: { triggerId: Schema.NullOr(Schema.String) },
  ClosedWho: {},
  OpenedAbout: {},
  ClosedAbout: {},
  MovedNow: { side: NowSide },
  PressedNow: {},
  Ignored: {},
});

const ParkModel = Schema.Struct({
  joined: Schema.Array(Schema.Finite),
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
        joined: (joined) => (joined.includes(start) ? joined.filter((s) => s !== start) : [...joined, start]),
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
      LocationHeader(h, { name: park.name, address: park.address, onInfo: ParkMessage.OpenedAbout() }),
      DayBar(h, park.day),
      Popover(h, {
        props: { open: model.who !== null, triggerId: model.who, side: "bottom", align: "start", sideOffset: 4 },
        onEmit: {
          RequestedOpen: ({ triggerId }) => ParkMessage.RequestedWho({ triggerId }),
          RequestedClose: () => ParkMessage.ClosedWho(),
          Settled: () => undefined,
        },
        view: (popover) => {
          const slot = (start: number) => {
            const past = start + 30 <= NOW;
            const going = goingAt(start, model.joined);
            const guests = going.map((entry) => entry.guest);
            return Slot(h, {
              start,
              past,
              guests,
              going: model.joined.includes(start),
              onJoin: ParkMessage.ToggledJoin({ start }),
              dogs:
                guests.length === 0
                  ? undefined
                  : popover.trigger({
                      element: DogRow(h, {
                        guests,
                        time: timeLabel(start),
                        past,
                        expanded: model.who === whoId(start),
                      }).attr("id", whoId(start)),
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
            // Scrolling closes who's going, as in the prototype: the popover
            // would otherwise ride over the header with its row.
            (model.who === null ? list : list.on("scroll", ParkMessage.ClosedWho()))
              .children(
                ...slots.filter((start) => start < current).map(slot),
                NowLine(h, NOW).key("now"),
                ...slots.filter((start) => start >= current).map(slot),
              ),
            popover.portal(h.div)?.children(
              popover.positioner(h.div).children(
                popover
                  .popup(h.div.class("who-pop"))
                  .attr("aria-label", "Who’s going")
                  .children(shown === null ? [] : WhoList(h, goingAt(shown, model.joined))),
              ),
            ),
          );
        },
      }),
      NowPill(h, {
        direction: model.now === "above" ? "up" : "down",
        shown: model.now !== "visible",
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
                .attr("aria-label", `About ${park.name}`)
                .children(...AboutContent(h, { ...park, onDone: ParkMessage.ClosedAbout() })),
            ),
          ),
      }),
    );
  },
});

/** The Park page story: the screen, then what to try. */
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
